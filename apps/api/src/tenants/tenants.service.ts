import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma, TenantStatus } from "@mindeye/database";
import { paginateParams, type PaginationQuery } from "@mindeye/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "../common/crypto/password.service";
import type { CreateTenantDto, UpdateTenantDto } from "./dto/tenant.dto";

@Injectable()
export class TenantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async list(query: PaginationQuery & { status?: TenantStatus }) {
    const { page, limit, search, status } = query;
    const where = {
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { slug: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.tenant.findMany({
        where,
        ...paginateParams(query),
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { users: true, customers: true, routers: true } } },
      }),
      this.prisma.tenant.count({ where }),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getById(id: string) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { id, deletedAt: null },
      include: { _count: { select: { users: true, customers: true, routers: true, packages: true } } },
    });
    if (!tenant) throw new NotFoundException("Tenant not found");
    return tenant;
  }

  async create(dto: CreateTenantDto) {
    const slug = dto.slug.toLowerCase();
    const exists = await this.prisma.tenant.findUnique({ where: { slug } });
    if (exists) throw new ConflictException("Tenant slug already in use");

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({
        data: {
          name: dto.name,
          slug,
          plan: dto.plan ?? "standard",
          timezone: dto.timezone ?? "Africa/Accra",
          currency: dto.currency ?? "GHS",
          contactEmail: dto.contactEmail,
          contactPhone: dto.contactPhone,
          address: dto.address,
        },
      });

      // Create the ISP owner account for the new tenant
      if (dto.owner) {
        if (dto.owner.password.length < 10) {
          throw new ConflictException("Owner password must be at least 10 characters");
        }
        const email = dto.owner.email.toLowerCase();
        const dup = await tx.user.findFirst({ where: { tenantId: tenant.id, email } });
        if (dup) throw new ConflictException("Owner email already exists in this tenant");

        const ownerRole = await tx.role.findFirst({
          where: { name: "ISP_OWNER", isSystem: true, tenantId: null },
        });
        const passwordHash = await this.passwords.hash(dto.owner.password);
        await tx.user.create({
          data: {
            tenantId: tenant.id,
            email,
            fullName: dto.owner.fullName,
            phone: dto.owner.phone,
            passwordHash,
            roles: ownerRole ? { create: [{ roleId: ownerRole.id }] } : undefined,
          },
        });
      }
      return tenant;
    });
  }

  async update(id: string, dto: UpdateTenantDto) {
    const existing = await this.prisma.tenant.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw new NotFoundException("Tenant not found");
    return this.prisma.tenant.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.plan !== undefined ? { plan: dto.plan } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.contactEmail !== undefined ? { contactEmail: dto.contactEmail } : {}),
        ...(dto.contactPhone !== undefined ? { contactPhone: dto.contactPhone } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.brandingJson !== undefined
          ? { brandingJson: dto.brandingJson as Prisma.InputJsonValue }
          : {}),
      },
    });
  }

  async suspend(id: string) {
    return this.update(id, { status: "SUSPENDED" });
  }
}
