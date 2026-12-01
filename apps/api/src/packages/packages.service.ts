import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";
import type { CreatePackageDto, ListPackagesQueryDto, UpdatePackageDto } from "./dto/package.dto";

@Injectable()
export class PackagesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPackagesQueryDto, actor: AuthPrincipal) {
    const { page = 1, limit = 50, search, type, serviceType, isActive } = query;
    const tenantId = this.requireTenant(actor);
    const where: Prisma.PackageWhereInput = {
      tenantId,
      deletedAt: null,
      ...(type ? { type: type as never } : {}),
      ...(serviceType ? { serviceType: serviceType as never } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.package.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ serviceType: "asc" }, { price: "asc" }],
        include: { _count: { select: { subscriptions: true, vouchers: true } } },
      }),
      this.prisma.package.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const pkg = await this.prisma.package.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { _count: { select: { subscriptions: true, vouchers: true } } },
    });
    if (!pkg) throw new NotFoundException("Package not found");
    return pkg;
  }

  async create(dto: CreatePackageDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    this.validateShape(dto);
    const pkg = await this.prisma.package.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        description: dto.description,
        type: dto.type,
        price: dto.price,
        currency: dto.currency ?? "GHS",
        durationMinutes: dto.durationMinutes ?? null,
        dataLimitBytes: dto.dataLimitBytes != null ? BigInt(dto.dataLimitBytes) : null,
        downloadKbps: dto.downloadKbps ?? null,
        uploadKbps: dto.uploadKbps ?? null,
        deviceLimit: dto.deviceLimit ?? 1,
        validityDays: dto.validityDays ?? null,
        serviceType: dto.serviceType ?? "HOTSPOT",
        autoRenew: dto.autoRenew ?? false,
        applicableRouterIds: dto.applicableRouterIds ?? [],
      },
    });
    await this.audit(actor, "package.create", pkg.id, { name: pkg.name });
    return pkg;
  }

  async update(id: string, dto: UpdatePackageDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.package.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Package not found");
    this.validateShape(dto);

    const pkg = await this.prisma.package.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.price !== undefined ? { price: dto.price } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes ?? null } : {}),
        ...(dto.dataLimitBytes !== undefined
          ? { dataLimitBytes: dto.dataLimitBytes != null ? BigInt(dto.dataLimitBytes) : null }
          : {}),
        ...(dto.downloadKbps !== undefined ? { downloadKbps: dto.downloadKbps ?? null } : {}),
        ...(dto.uploadKbps !== undefined ? { uploadKbps: dto.uploadKbps ?? null } : {}),
        ...(dto.deviceLimit !== undefined ? { deviceLimit: dto.deviceLimit ?? 1 } : {}),
        ...(dto.validityDays !== undefined ? { validityDays: dto.validityDays ?? null } : {}),
        ...(dto.serviceType !== undefined ? { serviceType: dto.serviceType } : {}),
        ...(dto.autoRenew !== undefined ? { autoRenew: dto.autoRenew } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.applicableRouterIds !== undefined
          ? { applicableRouterIds: dto.applicableRouterIds }
          : {}),
      },
    });
    await this.audit(actor, "package.update", id);
    return pkg;
  }

  async deactivate(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.package.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Package not found");
    await this.prisma.package.update({ where: { id }, data: { isActive: false } });
    await this.audit(actor, "package.deactivate", id);
    return { success: true };
  }

  /** Shape validation: time-based packages need durationMinutes; data-based need dataLimitBytes. */
  private validateShape(dto: Partial<CreatePackageDto>) {
    if (dto.type === "DATA_BASED" && dto.dataLimitBytes == null) {
      throw new BadRequestException("DATA_BASED packages require dataLimitBytes");
    }
    const timeBased = ["HOURLY", "DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL"].includes(
      dto.type ?? "",
    );
    if (timeBased && dto.durationMinutes == null) {
      throw new BadRequestException(`${dto.type} packages require durationMinutes`);
    }
  }

  private async audit(actor: AuthPrincipal, action: string, entityId: string, metadata?: object) {
    await this.prisma.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action,
        entityType: "Package",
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
