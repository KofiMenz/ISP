import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, type Package, type Voucher } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";
import { generateVoucherCode, normalizeVoucherCode, voucherCodeHash } from "./voucher-code";
import { AgentsService } from "../agents/agents.service";

export interface GenerateVouchersInput {
  count: number; // 1 = single
  packageId?: string;
  batchName?: string;
  price?: number;
  currency?: string;
  expiresAt?: string; // ISO date — voucher itself expires if unsold/unused
  prefix?: string; // optional batch prefix for readability (not part of uniqueness)
  agentId?: string; // allocate batch to an agent — commission accrues on each sale
}

const MAX_BATCH = 5000;

@Injectable()
export class VouchersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly agents: AgentsService,
  ) {}

  /** Generate a batch of vouchers. Codes are random, unique, hashed for lookup. */
  async generate(input: GenerateVouchersInput, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    if (input.count < 1 || input.count > MAX_BATCH) {
      throw new BadRequestException(`count must be between 1 and ${MAX_BATCH}`);
    }

    let pkg: Package | null = null;
    if (input.packageId) {
      pkg = await this.prisma.package.findFirst({
        where: { id: input.packageId, tenantId, deletedAt: null },
      });
      if (!pkg) throw new NotFoundException("Package not found");
      if (!pkg.isActive) throw new BadRequestException("Package is not active");
    }

    if (input.agentId) {
      const agent = await this.prisma.agent.findFirst({
        where: { id: input.agentId, tenantId, status: "ACTIVE" },
      });
      if (!agent) throw new NotFoundException("Active agent not found for this tenant");
    }

    const batch = await this.prisma.voucherBatch.create({
      data: {
        tenantId,
        name: input.batchName ?? `Batch ${new Date().toISOString().slice(0, 10)}`,
        packageId: input.packageId ?? null,
        price: input.price ?? pkg?.price ?? null,
        currency: input.currency ?? pkg?.currency ?? "GHS",
        totalCount: input.count,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        createdById: actor.userId,
        agentId: input.agentId ?? null,
      },
    });

    // Generate codes with collision retry — uniqueness enforced by @@unique(codeHash)
    const vouchers: Voucher[] = [];
    const attempts = input.count * 3;
    for (let i = 0; i < attempts && vouchers.length < input.count; i++) {
      const code = generateVoucherCode();
      const hash = voucherCodeHash(code);
      try {
        const v = await this.prisma.voucher.create({
          data: {
            tenantId,
            batchId: batch.id,
            packageId: input.packageId ?? null,
            code,
            codeHash: hash,
            status: "UNSOLD",
            price: input.price ?? pkg?.price ?? null,
            currency: input.currency ?? pkg?.currency ?? "GHS",
            expiresAt: batch.expiresAt,
          },
        });
        vouchers.push(v);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
        throw e;
      }
    }
    if (vouchers.length < input.count) {
      throw new ConflictException("Could not generate enough unique codes — retry");
    }

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "voucher.batch_generate",
        entityType: "VoucherBatch",
        entityId: batch.id,
        metadata: { count: vouchers.length, packageId: input.packageId },
      },
    });

    return { batch, vouchers };
  }

  async listBatches(actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    return this.prisma.voucherBatch.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { vouchers: true } },
        vouchers: {
          select: { status: true },
        },
      },
    }).then((batches) =>
      batches.map((b) => ({
        ...b,
        vouchers: undefined,
        statusCounts: b.vouchers.reduce<Record<string, number>>((acc, v) => {
          acc[v.status] = (acc[v.status] ?? 0) + 1;
          return acc;
        }, {}),
      })),
    );
  }

  async listVouchers(
    query: { page?: number; limit?: number; batchId?: string; status?: string; search?: string },
    actor: AuthPrincipal,
  ) {
    const { page = 1, limit = 50, batchId, status, search } = query;
    const tenantId = this.requireTenant(actor);
    const where = {
      tenantId,
      ...(batchId ? { batchId } : {}),
      ...(status ? { status: status as never } : {}),
      ...(search
        ? {
            OR: [
              { code: { contains: normalizeVoucherCode(search), mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.voucher.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          batch: { select: { id: true, name: true } },
          package: { select: { id: true, name: true } },
          customer: { select: { id: true, customerCode: true, fullName: true } },
        },
      }),
      this.prisma.voucher.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const voucher = await this.prisma.voucher.findFirst({
      where: { id, tenantId },
      include: { package: true, batch: true, customer: { select: { id: true, customerCode: true, fullName: true } } },
    });
    if (!voucher) throw new NotFoundException("Voucher not found");
    return voucher;
  }

  /** Look up a voucher by its printed code — used by redeem flow. */
  async findByCode(code: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const voucher = await this.prisma.voucher.findUnique({
      where: { codeHash: voucherCodeHash(code) },
      include: { package: true, batch: true },
    });
    if (!voucher || voucher.tenantId !== tenantId) {
      throw new NotFoundException("Voucher not found");
    }
    return voucher;
  }

  /**
   * Mark a voucher as sold to a customer/agent (inventory transfer).
   * Does NOT activate service — activation happens at redemption.
   */
  async markSold(id: string, customerId: string | null, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const voucher = await this.prisma.voucher.findFirst({
      where: { id, tenantId },
      include: { batch: { select: { agentId: true, price: true } } },
    });
    if (!voucher) throw new NotFoundException("Voucher not found");
    if (voucher.status !== "UNSOLD") {
      throw new BadRequestException(`Voucher is already ${voucher.status.toLowerCase()}`);
    }
    const updated = await this.prisma.voucher.update({
      where: { id },
      data: { status: "SOLD", customerId },
    });
    if (voucher.batchId) {
      await this.prisma.voucherBatch.update({
        where: { id: voucher.batchId },
        data: { soldCount: { increment: 1 } },
      });
    }
    // Commission accrual: batch allocated to an agent → record sale
    const agentId = voucher.batch?.agentId;
    const salePrice = Number(voucher.price ?? voucher.batch?.price ?? 0);
    if (agentId && salePrice > 0) {
      try {
        await this.agents.recordSale(
          tenantId,
          agentId,
          salePrice,
          `Voucher sale ${voucher.id}`,
          actor,
        );
      } catch (err) {
        // Sale already recorded — never block the sale on commission failure
      }
    }
    return updated;
  }

  /**
   * Redeem a voucher code: validates state, marks REDEEMED, and (when a
   * package is assigned) creates+activates a subscription for the customer.
   * Idempotent-ish: a REDEEMED voucher cannot be redeemed again.
   */
  async redeem(
    code: string,
    opts: { customerId?: string; agentId?: string; activateSubscription?: boolean },
    actor: AuthPrincipal | null,
  ) {
    const normalized = normalizeVoucherCode(code);
    const hash = voucherCodeHash(normalized);
    const tenantId = actor?.tenantId ?? null;

    const voucher = await this.prisma.voucher.findUnique({
      where: { codeHash: hash },
      include: { package: true, batch: true },
    });
    if (!voucher || (tenantId && voucher.tenantId !== tenantId)) {
      throw new NotFoundException("Invalid voucher code");
    }
    if (voucher.status === "REDEEMED") {
      throw new ConflictException("Voucher has already been redeemed");
    }
    if (voucher.status === "CANCELLED" || voucher.status === "EXPIRED") {
      throw new BadRequestException(`Voucher is ${voucher.status.toLowerCase()}`);
    }
    if (voucher.expiresAt && voucher.expiresAt < new Date() && voucher.status === "UNSOLD") {
      await this.prisma.voucher.update({ where: { id: voucher.id }, data: { status: "EXPIRED" } });
      throw new BadRequestException("Voucher has expired");
    }
    if (!voucher.packageId || !voucher.package) {
      throw new BadRequestException("Voucher has no package assigned");
    }
    if (!opts.customerId) {
      throw new BadRequestException("customerId is required for redemption");
    }

    const customer = await this.prisma.customer.findFirst({
      where: { id: opts.customerId, tenantId: voucher.tenantId, deletedAt: null },
    });
    if (!customer) throw new NotFoundException("Customer not found");
    if (customer.status !== "ACTIVE") {
      throw new BadRequestException(`Customer account is ${customer.status.toLowerCase()}`);
    }

    // Transaction: mark redeemed + create & activate subscription atomically
    const result = await this.prisma.$transaction(async (tx) => {
      const redeemed = await tx.voucher.update({
        where: { id: voucher.id },
        data: {
          status: "REDEEMED",
          redeemedAt: new Date(),
          redeemedBy: opts.customerId,
          customerId: opts.customerId,
        },
      });

      const now = new Date();
      let expiresAt: Date | null = null;
      if (voucher.package!.durationMinutes) {
        expiresAt = new Date(now.getTime() + voucher.package!.durationMinutes * 60_000);
      }
      if (voucher.package!.validityDays) {
        const vEnd = new Date(now.getTime() + voucher.package!.validityDays * 86_400_000);
        expiresAt = expiresAt ? new Date(Math.min(expiresAt.getTime(), vEnd.getTime())) : vEnd;
      }

      const subscription = await tx.subscription.create({
        data: {
          tenantId: voucher.tenantId,
          customerId: opts.customerId!,
          packageId: voucher.packageId!,
          status: opts.activateSubscription === false ? "PENDING" : "ACTIVE",
          source: "VOUCHER",
          startsAt: opts.activateSubscription === false ? null : now,
          activatedAt: opts.activateSubscription === false ? null : now,
          expiresAt: opts.activateSubscription === false ? null : expiresAt,
          autoRenew: voucher.package!.autoRenew,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId: voucher.tenantId,
          userId: actor?.userId ?? null,
          action: "voucher.redeem",
          entityType: "Voucher",
          entityId: voucher.id,
          metadata: { code: normalized, customerId: opts.customerId, subscriptionId: subscription.id },
        },
      });
      return { voucher: redeemed, subscription };
    });

    return result;
  }

  async cancel(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const voucher = await this.prisma.voucher.findFirst({ where: { id, tenantId } });
    if (!voucher) throw new NotFoundException("Voucher not found");
    if (!["UNSOLD", "SOLD"].includes(voucher.status)) {
      throw new BadRequestException(`Cannot cancel a ${voucher.status.toLowerCase()} voucher`);
    }
    return this.prisma.voucher.update({ where: { id }, data: { status: "CANCELLED" } });
  }

  /** CSV export of voucher codes in a batch (or filtered set). */
  async exportCsv(batchId: string | undefined, actor: AuthPrincipal): Promise<string> {
    const tenantId = this.requireTenant(actor);
    const vouchers = await this.prisma.voucher.findMany({
      where: { tenantId, ...(batchId ? { batchId } : {}) },
      orderBy: { createdAt: "asc" },
      select: { code: true, status: true, price: true, currency: true },
    });
    const esc = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [
      "code,status,price,currency",
      ...vouchers.map((v) => [v.code, v.status, v.price?.toString() ?? "", v.currency].map(esc).join(",")),
    ].join("\n");
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
