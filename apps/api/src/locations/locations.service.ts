import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

@Injectable()
export class LocationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    return this.prisma.location.findMany({
      where: { tenantId },
      include: { _count: { select: { customers: true, routers: true } } },
      orderBy: { name: "asc" },
    });
  }

  async create(
    dto: { name: string; type?: string; address?: string; parentId?: string },
    actor: AuthPrincipal,
  ) {
    const tenantId = this.requireTenant(actor);
    return this.prisma.location.create({
      data: {
        tenantId,
        name: dto.name.trim(),
        type: (dto.type as never) ?? "AREA",
        address: dto.address,
        parentId: dto.parentId || null,
      },
    });
  }

  async update(
    id: string,
    dto: { name?: string; type?: string; address?: string; parentId?: string },
    actor: AuthPrincipal,
  ) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.location.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Location not found");
    return this.prisma.location.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type as never } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId || null } : {}),
      },
    });
  }

  async remove(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.location.findFirst({
      where: { id, tenantId },
      include: { _count: { select: { customers: true, routers: true, children: true } } },
    });
    if (!existing) throw new NotFoundException("Location not found");
    if (existing._count.customers + existing._count.routers + existing._count.children > 0) {
      throw new BadRequestException("Location has associated records — reassign them first");
    }
    await this.prisma.location.delete({ where: { id } });
    return { success: true };
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
