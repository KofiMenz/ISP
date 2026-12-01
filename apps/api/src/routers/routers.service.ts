import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma, RouterStatus } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import { EncryptionService } from "../common/crypto/encryption.service";
import { RouterAdapterFactory } from "../network/router-adapter.factory";
import type { RouterConnectionInfo } from "../network/types";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";
import type { CreateRouterDto, ListRoutersQueryDto, UpdateRouterDto } from "./dto/router.dto";

@Injectable()
export class RoutersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    private readonly adapters: RouterAdapterFactory,
  ) {}

  async list(query: ListRoutersQueryDto, actor: AuthPrincipal) {
    const { page = 1, limit = 50, search, manufacturer, status, locationId } = query;
    const tenantId = this.requireTenant(actor);
    const where: Prisma.RouterWhereInput = {
      tenantId,
      deletedAt: null,
      ...(manufacturer ? { manufacturer: manufacturer as never } : {}),
      ...(status ? { status: status as never } : {}),
      ...(locationId ? { locationId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { host: { contains: search } },
              { model: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.router.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { name: "asc" },
        include: {
          location: { select: { id: true, name: true } },
          capability: true,
          // credentials intentionally excluded — never leave the API
        },
      }),
      this.prisma.router.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const router = await this.prisma.router.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        location: true,
        capability: true,
        credential: {
          select: { id: true, rotatedAt: true, createdAt: true, updatedAt: true }, // no secrets
        },
        radiusNas: { select: { id: true, name: true, nasIpAddress: true, status: true } },
      },
    });
    if (!router) throw new NotFoundException("Router not found");
    return router;
  }

  async create(dto: CreateRouterDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const host = dto.host.trim();

    if (dto.locationId) {
      const loc = await this.prisma.location.findFirst({ where: { id: dto.locationId, tenantId } });
      if (!loc) throw new BadRequestException("Location not found in this tenant");
    }

    const router = await this.prisma.$transaction(async (tx) => {
      const r = await tx.router.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          manufacturer: dto.manufacturer,
          model: dto.model,
          host,
          apiPort: dto.apiPort ?? (dto.manufacturer === "MIKROTIK" ? 8728 : 443),
          locationId: dto.locationId || null,
          notes: dto.notes,
        },
      });
      await tx.routerCredential.create({
        data: {
          routerId: r.id,
          usernameEnc: this.encryption.encrypt(dto.apiUsername),
          passwordEnc: this.encryption.encrypt(dto.apiPassword),
          apiSecretEnc: dto.apiSecret ? this.encryption.encrypt(dto.apiSecret) : null,
        },
      });
      const caps = this.adapters.get(dto.manufacturer).capabilities;
      await tx.routerCapability.create({
        data: {
          routerId: r.id,
          supportsPPPoE: caps.supportsPPPoE,
          supportsHotspot: caps.supportsHotspot,
          supportsVoucher: caps.supportsVoucher,
          supportsRadius: caps.supportsRadius,
          supportsSessions: caps.supportsSessions,
          supportsBandwidth: caps.supportsBandwidth,
          supportsCaptivePortal: caps.supportsCaptivePortal,
          supportsFirmware: caps.supportsFirmware,
          notes: caps.notes,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actor.userId,
          action: "router.create",
          entityType: "Router",
          entityId: r.id,
          metadata: { name: r.name, manufacturer: r.manufacturer, host: r.host },
        },
      });
      return r;
    });
    return this.getById(router.id, actor);
  }

  async update(id: string, dto: UpdateRouterDto, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.router.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) throw new NotFoundException("Router not found");

    return this.prisma.$transaction(async (tx) => {
      const router = await tx.router.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.model !== undefined ? { model: dto.model } : {}),
          ...(dto.host !== undefined ? { host: dto.host.trim() } : {}),
          ...(dto.apiPort !== undefined ? { apiPort: dto.apiPort } : {}),
          ...(dto.locationId !== undefined ? { locationId: dto.locationId || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });

      // Rotate credentials only when new values are supplied
      if (dto.apiUsername || dto.apiPassword) {
        const cred = await tx.routerCredential.findUnique({ where: { routerId: id } });
        const username = dto.apiUsername ?? (cred ? this.encryption.decrypt(cred.usernameEnc) : "");
        const password = dto.apiPassword ?? (cred ? this.encryption.decrypt(cred.passwordEnc) : "");
        await tx.routerCredential.upsert({
          where: { routerId: id },
          create: {
            routerId: id,
            usernameEnc: this.encryption.encrypt(username),
            passwordEnc: this.encryption.encrypt(password),
          },
          update: {
            usernameEnc: this.encryption.encrypt(username),
            passwordEnc: this.encryption.encrypt(password),
            rotatedAt: new Date(),
          },
        });
      }
      return router;
    }).then(() => this.getById(id, actor));
  }

  async remove(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.router.findFirst({ where: { id, tenantId, deletedAt: null } });
    if (!existing) throw new NotFoundException("Router not found");
    await this.prisma.router.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "router.delete",
        entityType: "Router",
        entityId: id,
      },
    });
    return { success: true };
  }

  /** Live health check via the vendor adapter; persists status + lastSeenAt. */
  async check(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const router = await this.prisma.router.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { credential: true },
    });
    if (!router) throw new NotFoundException("Router not found");
    if (!router.credential) {
      await this.setStatus(id, "UNKNOWN");
      return { reachable: false, error: "No credentials configured" };
    }

    const conn = this.toConnection(router);
    const adapter = this.adapters.get(router.manufacturer);
    const health = await adapter.getHealth(conn);

    await this.prisma.router.update({
      where: { id },
      data: {
        status: health.reachable ? "ONLINE" : "OFFLINE",
        lastSeenAt: health.reachable ? new Date() : router.lastSeenAt,
      },
    });
    await this.prisma.networkEvent.create({
      data: {
        tenantId,
        routerId: id,
        type: health.reachable ? "router_online" : "router_offline",
        severity: health.reachable ? "INFO" : "WARNING",
        message: health.reachable
          ? `${router.name} is online (${health.identity ?? router.host}, ${health.latencyMs}ms)`
          : `${router.name} unreachable: ${health.error ?? "timeout"}`,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "router.health_check",
        entityType: "Router",
        entityId: id,
        metadata: { reachable: health.reachable, latencyMs: health.latencyMs },
      },
    });
    return health;
  }

  /** Live sessions from the router (requires adapter support). */
  async liveSessions(id: string, service: "pppoe" | "hotspot", actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const router = await this.prisma.router.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { credential: true, capability: true },
    });
    if (!router) throw new NotFoundException("Router not found");
    const adapter = this.adapters.get(router.manufacturer);
    if (!adapter.listSessions || !router.capability?.supportsSessions) {
      return { supported: false, sessions: [] };
    }
    if (!router.credential) return { supported: true, sessions: [] };
    const sessions = await adapter.listSessions(this.toConnection(router), service);
    return { supported: true, sessions };
  }

  /** Disconnect a live session on the router. */
  async disconnectSession(
    id: string,
    service: "pppoe" | "hotspot",
    sessionId: string,
    actor: AuthPrincipal,
  ) {
    const tenantId = this.requireTenant(actor);
    const router = await this.prisma.router.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: { credential: true },
    });
    if (!router) throw new NotFoundException("Router not found");
    const adapter = this.adapters.get(router.manufacturer);
    if (!adapter.disconnectSession) {
      throw new BadRequestException("This vendor does not support session disconnect via API");
    }
    await adapter.disconnectSession(this.toConnection(router), sessionId, service);
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor.userId,
        action: "router.disconnect_session",
        entityType: "Router",
        entityId: id,
        metadata: { service, sessionId },
      },
    });
    return { success: true };
  }

  capabilityMatrix() {
    return this.adapters.capabilityMatrix();
  }

  private async setStatus(id: string, status: RouterStatus) {
    await this.prisma.router.update({ where: { id }, data: { status } });
  }

  private toConnection(router: {
    id: string;
    host: string;
    apiPort: number;
    manufacturer: "MIKROTIK" | "UBNT_UNIFI" | "TP_LINK_OMADA" | "RUIJIE_REYEE" | "GENERIC";
    credential: { usernameEnc: string; passwordEnc: string; apiSecretEnc: string | null } | null;
  }): RouterConnectionInfo {
    if (!router.credential) {
      throw new BadRequestException("Router has no stored credentials");
    }
    return {
      id: router.id,
      host: router.host,
      apiPort: router.apiPort,
      manufacturer: router.manufacturer,
      credentials: {
        username: this.encryption.decrypt(router.credential.usernameEnc),
        password: this.encryption.decrypt(router.credential.passwordEnc),
        apiSecret: router.credential.apiSecretEnc
          ? this.encryption.decrypt(router.credential.apiSecretEnc)
          : undefined,
      },
    };
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
