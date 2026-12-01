import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

const SETTINGS_FIELDS = [
  "name", "timezone", "currency", "language", "taxRate",
  "contactEmail", "contactPhone", "address", "brandingJson",
] as const;

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant || tenant.deletedAt) throw new NotFoundException("Tenant not found");
    const settings: Record<string, unknown> = { plan: tenant.plan, status: tenant.status, slug: tenant.slug };
    for (const f of SETTINGS_FIELDS) settings[f] = tenant[f];
    return settings;
  }

  async update(dto: Record<string, unknown>, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const data: Record<string, unknown> = {};
    for (const f of SETTINGS_FIELDS) {
      if (dto[f] !== undefined) data[f] = dto[f];
    }
    if (Object.keys(data).length === 0) throw new BadRequestException("No updatable fields provided");
    if (data.taxRate !== undefined) data.taxRate = Number(data.taxRate);
    const tenant = await this.prisma.tenant.update({
      where: { id: tenantId },
      data,
      select: { id: true, name: true, slug: true, timezone: true, currency: true, language: true, taxRate: true, contactEmail: true, contactPhone: true, address: true, brandingJson: true, plan: true, status: true },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "tenant.settings.update",
        entityType: "Tenant",
        entityId: tenantId,
        metadata: { fields: Object.keys(data) },
      },
    });
    return tenant;
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
