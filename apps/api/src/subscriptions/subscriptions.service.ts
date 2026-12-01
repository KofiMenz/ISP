import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma, SubscriptionStatus } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

export interface CreateSubscriptionInput {
  customerId: string;
  packageId: string;
  activateNow?: boolean; // staff override — normally activation follows verified payment/voucher
  source?: "MANUAL" | "VOUCHER" | "PAYMENT" | "AUTO_RENEW";
  paymentId?: string;
}

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: {
    page?: number; limit?: number; search?: string;
    status?: SubscriptionStatus; customerId?: string;
  }, actor: AuthPrincipal) {
    const { page = 1, limit = 20, search, status, customerId } = query;
    const tenantId = this.requireTenant(actor);
    const where: Prisma.SubscriptionWhereInput = {
      tenantId,
      ...(status ? { status } : {}),
      ...(customerId ? { customerId } : {}),
      ...(search
        ? {
            OR: [
              { customer: { fullName: { contains: search, mode: "insensitive" } } },
              { customer: { phone: { contains: search } } },
              { customer: { customerCode: { contains: search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.subscription.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          customer: { select: { id: true, customerCode: true, fullName: true, phone: true, status: true } },
          package: { select: { id: true, name: true, type: true, price: true, currency: true, serviceType: true } },
        },
      }),
      this.prisma.subscription.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const sub = await this.prisma.subscription.findFirst({
      where: { id, tenantId },
      include: {
        customer: true,
        package: true,
      },
    });
    if (!sub) throw new NotFoundException("Subscription not found");
    return sub;
  }

  async create(input: CreateSubscriptionInput, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);

    const [customer, pkg] = await Promise.all([
      this.prisma.customer.findFirst({ where: { id: input.customerId, tenantId, deletedAt: null } }),
      this.prisma.package.findFirst({ where: { id: input.packageId, tenantId, deletedAt: null } }),
    ]);
    if (!customer) throw new NotFoundException("Customer not found");
    if (!pkg) throw new NotFoundException("Package not found");
    if (!pkg.isActive) throw new BadRequestException("Package is not active");
    if (customer.status !== "ACTIVE") {
      throw new BadRequestException(`Customer account is ${customer.status.toLowerCase()}`);
    }

    // One active subscription per customer+package service type guard:
    // allow multiple, but warn-free — ISPs sell stacked packages.
    const sub = await this.prisma.subscription.create({
      data: {
        tenantId,
        customerId: input.customerId,
        packageId: input.packageId,
        status: "PENDING",
        source: input.source ?? "MANUAL",
        paymentId: input.paymentId,
        autoRenew: pkg.autoRenew,
      },
      include: { customer: true, package: true },
    });
    await this.audit(actor, "subscription.create", sub.id, {
      customerId: input.customerId,
      packageId: input.packageId,
    });

    if (input.activateNow) {
      return this.activate(sub.id, actor, "manual activation");
    }
    return sub;
  }

  /**
   * Activate a pending subscription: sets startsAt/activatedAt/expiresAt from
   * the package duration & validity window. Called after verified payment,
   * voucher redemption, or authorized manual activation.
   */
  async activate(id: string, actor: AuthPrincipal | null, reason: string) {
    const tenantId = actor?.tenantId ?? null;
    const sub = await this.prisma.subscription.findFirst({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      include: { package: true },
    });
    if (!sub) throw new NotFoundException("Subscription not found");
    if (sub.status === "ACTIVE") return sub; // idempotent
    if (sub.status !== "PENDING" && sub.status !== "SUSPENDED" && sub.status !== "EXPIRED") {
      throw new BadRequestException(`Cannot activate a ${sub.status.toLowerCase()} subscription`);
    }

    const now = new Date();
    let expiresAt: Date | null = null;
    if (sub.package.durationMinutes) {
      expiresAt = new Date(now.getTime() + sub.package.durationMinutes * 60_000);
    }
    if (sub.package.validityDays) {
      const validityEnd = new Date(now.getTime() + sub.package.validityDays * 86_400_000);
      expiresAt = expiresAt ? new Date(Math.min(expiresAt.getTime(), validityEnd.getTime())) : validityEnd;
    }

    const updated = await this.prisma.subscription.update({
      where: { id },
      data: {
        status: "ACTIVE",
        startsAt: now,
        activatedAt: now,
        expiresAt,
      },
      include: { customer: true, package: true },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId: sub.tenantId,
        userId: actor?.userId ?? null,
        action: "subscription.activate",
        entityType: "Subscription",
        entityId: id,
        metadata: { reason, expiresAt: expiresAt?.toISOString() ?? null },
      },
    });
    return updated;
  }

  async suspend(id: string, actor: AuthPrincipal, reason?: string) {
    return this.setStatus(id, "SUSPENDED", actor, reason);
  }

  async cancel(id: string, actor: AuthPrincipal, reason?: string) {
    return this.setStatus(id, "CANCELLED", actor, reason);
  }

  async resume(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const sub = await this.prisma.subscription.findFirst({ where: { id, tenantId } });
    if (!sub) throw new NotFoundException("Subscription not found");
    if (sub.status !== "SUSPENDED") {
      throw new BadRequestException("Only suspended subscriptions can be resumed");
    }
    return this.prisma.subscription.update({ where: { id }, data: { status: "ACTIVE" } });
  }

  private async setStatus(
    id: string,
    status: SubscriptionStatus,
    actor: AuthPrincipal,
    reason?: string,
  ) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.subscription.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Subscription not found");
    const updated = await this.prisma.subscription.update({ where: { id }, data: { status } });
    await this.audit(actor, `subscription.${status.toLowerCase()}`, id, { reason });
    return updated;
  }

  /**
   * Expire subscriptions whose expiresAt has passed. Intended to be invoked
   * by a scheduled worker (BullMQ repeatable job — Phase 12 wires the cron).
   * Returns count expired.
   */
  async expireDueSubscriptions(): Promise<number> {
    const result = await this.prisma.subscription.updateMany({
      where: {
        status: "ACTIVE",
        expiresAt: { lt: new Date() },
      },
      data: { status: "EXPIRED" },
    });
    if (result.count > 0) {
      // eslint-disable-next-line no-console
      console.log(`[subscriptions] expired ${result.count} subscription(s)`);
    }
    return result.count;
  }

  /** Renew: creates a new PENDING subscription for the same customer+package. */
  async renew(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const sub = await this.prisma.subscription.findFirst({
      where: { id, tenantId },
      include: { package: true },
    });
    if (!sub) throw new NotFoundException("Subscription not found");
    return this.create(
      {
        customerId: sub.customerId,
        packageId: sub.packageId,
        source: "MANUAL",
      },
      actor,
    );
  }

  private async audit(actor: AuthPrincipal, action: string, entityId: string, metadata?: object) {
    await this.prisma.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action,
        entityType: "Subscription",
        entityId,
        metadata: metadata as never,
      },
    });
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
