import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { CustomerStatus, Prisma } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";
import type {
  CreateCustomerDto,
  ListCustomersQueryDto,
  UpdateCustomerDto,
} from "./dto/customer.dto";
import { importCustomersSchema } from "./dto/customer.dto";

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListCustomersQueryDto, actor: AuthPrincipal) {
    const { page = 1, limit = 20, search, status, category, locationId } = query;
    const tenantId = this.requireTenant(actor);
    const where: Prisma.CustomerWhereInput = {
      tenantId,
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(category ? { category: category as never } : {}),
      ...(locationId ? { locationId } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: "insensitive" } },
              { phone: { contains: search } },
              { email: { contains: search, mode: "insensitive" } },
              { customerCode: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          location: { select: { id: true, name: true } },
          _count: { select: { subscriptions: true, payments: true } },
        },
      }),
      this.prisma.customer.count({ where }),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const customer = await this.prisma.customer.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        profile: true,
        location: true,
        subscriptions: {
          orderBy: { createdAt: "desc" },
          take: 20,
          include: { package: { select: { id: true, name: true, type: true } } },
        },
        payments: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true, amount: true, currency: true, method: true,
            status: true, provider: true, paidAt: true, createdAt: true,
          },
        },
      },
    });
    if (!customer) throw new NotFoundException("Customer not found");
    return customer;
  }

  async create(dto: CreateCustomerDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const phone = this.normalizePhone(dto.phone);
    const dup = await this.prisma.customer.findFirst({
      where: { tenantId, phone, deletedAt: null },
    });
    if (dup) throw new ConflictException("A customer with this phone number already exists");

    const customerCode = await this.nextCustomerCode(tenantId);
    return this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          tenantId,
          customerCode,
          fullName: dto.fullName.trim(),
          phone,
          email: dto.email?.toLowerCase(),
          address: dto.address,
          category: dto.category ?? "HOME",
          locationId: dto.locationId || null,
          notes: dto.notes,
          profile: { create: {} },
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actor.userId,
          action: "customer.create",
          entityType: "Customer",
          entityId: customer.id,
          metadata: { customerCode, phone },
        },
      });
      return customer;
    });
  }

  async update(id: string, dto: UpdateCustomerDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.customer.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Customer not found");

    const phone = dto.phone ? this.normalizePhone(dto.phone) : undefined;
    if (phone && phone !== existing.phone) {
      const dup = await this.prisma.customer.findFirst({
        where: { tenantId, phone, deletedAt: null, NOT: { id } },
      });
      if (dup) throw new ConflictException("Phone number already in use");
    }

    return this.prisma.customer.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.toLowerCase() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.category !== undefined ? { category: dto.category as never } : {}),
        ...(dto.locationId !== undefined ? { locationId: dto.locationId || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
    });
  }

  async setStatus(id: string, status: CustomerStatus, actor: AuthPrincipal, reason?: string) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.customer.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Customer not found");

    const customer = await this.prisma.customer.update({
      where: { id },
      data: { status },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: `customer.${status === "ACTIVE" ? "reactivate" : "suspend"}`,
        entityType: "Customer",
        entityId: id,
        metadata: { reason, from: existing.status, to: status },
      },
    });
    return customer;
  }

  async remove(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.customer.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { _count: { select: { subscriptions: { where: { status: "ACTIVE" } } } } },
    });
    if (!existing) throw new NotFoundException("Customer not found");
    if (existing._count.subscriptions > 0) {
      throw new BadRequestException(
        "Cannot delete a customer with active subscriptions — suspend instead",
      );
    }
    await this.prisma.customer.update({
      where: { id },
      data: { deletedAt: new Date(), status: "CLOSED" },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "customer.delete",
        entityType: "Customer",
        entityId: id,
      },
    });
    return { success: true };
  }

  async importCustomers(payload: unknown, actor: AuthPrincipal) {
    const parsed = importCustomersSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestException({ message: "Invalid import payload", issues: parsed.error.issues });
    }
    const tenantId = this.requireTenant(actor);
    const results = { created: 0, skipped: 0, errors: [] as { index: number; error: string }[] };

    for (let i = 0; i < parsed.data.customers.length; i++) {
      const c = parsed.data.customers[i];
      try {
        const phone = this.normalizePhone(c.phone);
        const dup = await this.prisma.customer.findFirst({
          where: { tenantId, phone, deletedAt: null },
        });
        if (dup) {
          results.skipped++;
          continue;
        }
        const customerCode = await this.nextCustomerCode(tenantId);
        await this.prisma.customer.create({
          data: {
            tenantId,
            customerCode,
            fullName: c.fullName.trim(),
            phone,
            email: c.email || undefined,
            address: c.address,
            category: c.category ?? "HOME",
            notes: c.notes,
            profile: { create: {} },
          },
        });
        results.created++;
      } catch (err) {
        results.errors.push({
          index: i,
          error: err instanceof Error ? err.message : "Unknown error",
        });
      }
    }
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "customer.import",
        metadata: { created: results.created, skipped: results.skipped, errors: results.errors.length },
      },
    });
    return results;
  }

  async exportCsv(query: ListCustomersQueryDto, actor: AuthPrincipal): Promise<string> {
    const { data } = await this.list({ ...query, limit: 10000 }, actor);
    const escape = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = "customerCode,fullName,phone,email,address,category,status,location,createdAt";
    const rows = data.map((c) =>
      [
        c.customerCode, c.fullName, c.phone, c.email, c.address,
        c.category, c.status, c.location?.name ?? "", c.createdAt?.toISOString?.() ?? "",
      ]
        .map(escape)
        .join(","),
    );
    return [header, ...rows].join("\n");
  }

  /** Sequential human-friendly customer code: CUST-000001, tenant-scoped. */
  private async nextCustomerCode(tenantId: string): Promise<string> {
    const count = await this.prisma.customer.count({ where: { tenantId, deletedAt: null } });
    return `CUST-${String(count + 1).padStart(6, "0")}`;
  }

  private normalizePhone(phone: string): string {
    const digits = phone.replace(/[^\d+]/g, "");
    // Ghana numbers: accept 0XXXXXXXXX, +233XXXXXXXXX, 233XXXXXXXXX
    if (/^0\d{9}$/.test(digits)) return `+233${digits.slice(1)}`;
    if (/^233\d{9}$/.test(digits)) return `+${digits}`;
    if (/^\+233\d{9}$/.test(digits)) return digits;
    return digits; // international — stored as given
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
