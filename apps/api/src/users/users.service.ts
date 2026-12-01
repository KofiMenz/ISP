import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@mindeye/database";
import { paginateParams, type PaginationQuery } from "@mindeye/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "../common/crypto/password.service";
import type {
  CreateUserDto,
  ListUsersQueryDto,
  ResetPasswordDto,
  UpdateUserDto,
} from "./dto/user.dto";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
  ) {}

  async list(query: ListUsersQueryDto, actor: AuthPrincipal) {
    const { page = 1, limit = 20, search, status } = query;
    const where: Prisma.UserWhereInput = {
      ...(actor.isSuperAdmin ? {} : { tenantId: actor.tenantId }),
      deletedAt: null,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: "insensitive" } },
              { fullName: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        ...paginateParams({ page, limit, search: "" } as PaginationQuery),
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          isSuperAdmin: true,
          lastLoginAt: true,
          createdAt: true,
          roles: { select: { role: { select: { name: true } } } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      data: data.map((u) => ({ ...u, roles: u.roles.map((r) => r.role.name) })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const user = await this.prisma.user.findFirst({
      where: {
        id,
        ...(actor.isSuperAdmin ? {} : { tenantId: actor.tenantId }),
        deletedAt: null,
      },
      include: {
        roles: { include: { role: { select: { id: true, name: true } } } },
        _count: { select: { sessions: true } },
      },
    });
    if (!user) throw new NotFoundException("User not found");
    const { passwordHash, ...rest } = user;
    return {
      ...rest,
      roles: rest.roles.map((r) => r.role),
    };
  }

  async create(dto: CreateUserDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const email = dto.email.toLowerCase();

    const exists = await this.prisma.user.findFirst({
      where: { tenantId, email, deletedAt: null },
    });
    if (exists) throw new ConflictException("A user with this email already exists");

    const roles = await this.resolveRoles(dto.roles, tenantId);
    const passwordHash = await this.passwords.hash(dto.password);

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          tenantId,
          email,
          fullName: dto.fullName,
          phone: dto.phone,
          passwordHash,
          roles: { create: roles.map((r) => ({ roleId: r.id })) },
        },
        include: { roles: { include: { role: { select: { name: true } } } } },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actor.userId,
          action: "user.create",
          entityType: "User",
          entityId: user.id,
          metadata: { email, roles: dto.roles },
        },
      });
      const { passwordHash: _ph, ...safe } = user;
      return { ...safe, roles: user.roles.map((r) => r.role.name) };
    });
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthPrincipal) {
    const tenantId = actor.isSuperAdmin ? null : actor.tenantId;
    const existing = await this.prisma.user.findFirst({
      where: {
        id,
        ...(actor.isSuperAdmin ? {} : { tenantId: actor.tenantId }),
        deletedAt: null,
      },
    });
    if (!existing) throw new NotFoundException("User not found");
    if (existing.isSuperAdmin && !actor.isSuperAdmin) {
      throw new BadRequestException("Cannot modify a super admin");
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.roles) {
        const roles = await this.resolveRoles(dto.roles, tenantId ?? "");
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({
          data: roles.map((r) => ({ userId: id, roleId: r.id })),
        });
      }
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          // Changing status/roles invalidates sessions implicitly on next refresh check
          ...(dto.status === "SUSPENDED" ? {} : {}),
        },
        include: { roles: { include: { role: { select: { name: true } } } } },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actor.userId,
          action: "user.update",
          entityType: "User",
          entityId: id,
          metadata: dto as unknown as Prisma.InputJsonValue,
        },
      });
      const { passwordHash: _ph, ...safe } = user;
      return { ...safe, roles: user.roles.map((r) => r.role.name) };
    });
  }

  async resetPassword(id: string, dto: ResetPasswordDto, actor: AuthPrincipal) {
    const tenantId = actor.isSuperAdmin ? null : actor.tenantId;
    const existing = await this.prisma.user.findFirst({
      where: {
        id,
        ...(actor.isSuperAdmin ? {} : { tenantId: actor.tenantId }),
        deletedAt: null,
      },
    });
    if (!existing) throw new NotFoundException("User not found");

    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { passwordHash } }),
      // Revoke all sessions — forces re-login with the new password
      this.prisma.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: {
          tenantId,
          userId: actor.userId,
          action: "user.reset_password",
          entityType: "User",
          entityId: id,
        },
      }),
    ]);
    return { success: true };
  }

  async suspend(id: string, actor: AuthPrincipal) {
    return this.update(id, { status: "SUSPENDED" }, actor);
  }

  private async resolveRoles(names: string[], tenantId: string) {
    const roles = await this.prisma.role.findMany({
      where: {
        name: { in: names },
        OR: [{ tenantId }, { tenantId: null, isSystem: true }],
      },
    });
    const found = new Set(roles.map((r) => r.name));
    const missing = names.filter((n) => !found.has(n));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown roles: ${missing.join(", ")}`);
    }
    return roles;
  }

  /** Tenant-scoped actors can only see their tenant; super admins see all. */
  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) {
      throw new BadRequestException("A tenant context is required to create users");
    }
    return actor.tenantId;
  }
}
