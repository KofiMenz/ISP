import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import { EncryptionService } from "../common/crypto/encryption.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

export interface CreateNasInput {
  name: string;
  nasIpAddress: string;
  secret: string;
  routerId?: string;
  shortname?: string;
  type?: string;
}

@Injectable()
export class RadiusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
  ) {}

  // ---------- NAS management ----------

  async listNas(actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const nasList = await this.prisma.radiusNas.findMany({
      where: { tenantId },
      orderBy: { name: "asc"},
      include: { router: { select: { id: true, name: true, status: true } } },
    });
    // Never expose the secret — only whether one is set
    return nasList.map(({ secretEnc, ...rest }) => ({ ...rest, hasSecret: !!secretEnc }));
  }

  async createNas(input: CreateNasInput, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const dup = await this.prisma.radiusNas.findUnique({ where: { nasIpAddress: input.nasIpAddress } });
    if (dup) throw new BadRequestException("A NAS with this IP already exists");
    if (input.routerId) {
      const router = await this.prisma.router.findFirst({
        where: { id: input.routerId, tenantId, deletedAt: null },
      });
      if (!router) throw new NotFoundException("Router not found");
    }
    const nas = await this.prisma.radiusNas.create({
      data: {
        tenantId,
        name: input.name.trim(),
        nasIpAddress: input.nasIpAddress,
        secretEnc: this.encryption.encrypt(input.secret),
        routerId: input.routerId || null,
        shortname: input.shortname,
        type: input.type,
      },
      include: { router: { select: { id: true, name: true } } },
    });
    const { secretEnc, ...safe } = nas;
    return { ...safe, hasSecret: true };
  }

  async updateNas(
    id: string,
    input: Partial<CreateNasInput>,
    actor: AuthPrincipal,
  ) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.radiusNas.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("NAS not found");
    const nas = await this.prisma.radiusNas.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.shortname !== undefined ? { shortname: input.shortname } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.routerId !== undefined ? { routerId: input.routerId || null } : {}),
        ...(input.secret !== undefined ? { secretEnc: this.encryption.encrypt(input.secret) } : {}),
      },
    });
    const { secretEnc, ...safe } = nas;
    return { ...safe, hasSecret: true };
  }

  async removeNas(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.radiusNas.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("NAS not found");
    await this.prisma.radiusNas.delete({ where: { id } });
    return { success: true };
  }

  /** Decrypt NAS secret for FreeRADIUS clients.conf generation (server-side only). */
  async getNasSecret(id: string, actor: AuthPrincipal): Promise<string> {
    const tenantId = this.requireTenant(actor);
    const nas = await this.prisma.radiusNas.findFirst({ where: { id, tenantId } });
    if (!nas) throw new NotFoundException("NAS not found");
    return this.encryption.decrypt(nas.secretEnc);
  }

  // ---------- Accounting reconciliation ----------

  /**
   * Reconcile FreeRADIUS radacct rows into RadiusSession / RadiusAccounting.
   * Idempotent: RadiusAccounting dedupe is enforced by the service (the DB
   * unique index on (acctSessionId, acctStatusType, recordedAt) is a backstop).
   *
   * This method is designed to be called by a scheduled worker; exposed via
   * POST /radius/reconcile for manual runs until BullMQ jobs land (Phase 12).
   */
  async reconcileAccounting(batchSize = 500): Promise<{ processed: number; sessionsUpserted: number }> {
    // Read unprocessed radacct rows via raw SQL (FreeRADIUS owns those tables)
    const rows = await this.prisma.$queryRaw<
      {
        radacctid: bigint;
        acctsessionid: string;
        acctuniqueid: string;
        username: string;
        nasipaddress: string;
        acctstarttime: Date | null;
        acctstoptime: Date | null;
        acctsessiontime: bigint | null;
        acctinputoctets: bigint | null;
        acctoutputoctets: bigint | null;
        callingstationid: string | null;
        framedipaddress: string | null;
        acctterminatecause: string | null;
        servicetype: string | null;
      }[]
    >`
      SELECT radacctid, acctsessionid, acctuniqueid, username, nasipaddress::text,
             acctstarttime, acctstoptime, acctsessiontime,
             acctinputoctets, acctoutputoctets, callingstationid,
             framedipaddress::text, acctterminatecause, servicetype
      FROM radacct
      WHERE acctstoptime IS NULL OR acctstoptime > NOW() - INTERVAL '7 days'
      ORDER BY acctstarttime DESC NULLS LAST
      LIMIT ${batchSize}
    `;

    let processed = 0;
    let sessionsUpserted = 0;

    for (const row of rows) {
      try {
        // Resolve tenant via NAS IP → RadiusNas → tenantId
        const nas = await this.prisma.radiusNas.findUnique({
          where: { nasIpAddress: row.nasipaddress },
        });
        if (!nas) continue; // unknown NAS — skip safely

        // Match customer by username (customerCode or voucher code or pppoe username)
        const customer = await this.prisma.customer.findFirst({
          where: {
            tenantId: nas.tenantId,
            deletedAt: null,
            OR: [
              { customerCode: row.username },
              { phone: row.username },
            ],
          },
        });

        // Upsert RadiusSession keyed on acctSessionId (unique per session)
        const session = await this.prisma.radiusSession.upsert({
          where: { id: await this.sessionIdFor(row.acctsessionid, nas.tenantId) },
          create: {
            tenantId: nas.tenantId,
            customerId: customer?.id ?? null,
            username: row.username,
            nasIpAddress: row.nasipaddress,
            framedIpAddress: row.framedipaddress,
            callingStationId: row.callingstationid,
            startedAt: row.acctstarttime ?? new Date(),
            stoppedAt: row.acctstoptime,
            acctSessionId: row.acctsessionid,
            terminateCause: row.acctterminatecause,
            serviceType: this.mapServiceType(row.servicetype),
          },
          update: {
            stoppedAt: row.acctstoptime,
            terminateCause: row.acctterminatecause,
            framedIpAddress: row.framedipaddress,
          },
        });
        sessionsUpserted++;

        // Accounting record — dedupe by acctSessionId+uniqueid
        const exists = await this.prisma.radiusAccounting.findFirst({
          where: { acctSessionId: row.acctsessionid },
          select: { id: true },
        });
        if (!exists) {
          await this.prisma.radiusAccounting.create({
            data: {
              tenantId: nas.tenantId,
              sessionId: session.id,
              acctSessionId: row.acctsessionid,
              username: row.username,
              nasIpAddress: row.nasipaddress,
              acctStatusType: row.acctstoptime ? "Stop" : "Interim-Update",
              acctInputOctets: BigInt(row.acctinputoctets ?? 0),
              acctOutputOctets: BigInt(row.acctoutputoctets ?? 0),
              acctSessionTime: Number(row.acctsessiontime ?? 0),
              recordedAt: row.acctstarttime ?? new Date(),
            },
          });
        }
        processed++;
      } catch {
        // Per-row failure must not abort the batch — log and continue
        // eslint-disable-next-line no-console
        console.warn(`[radius] reconcile skipped radacctid=${row.radacctid}`);
      }
    }
    return { processed, sessionsUpserted };
  }

  /** Deterministic session id so upserts are idempotent across runs. */
  private async sessionIdFor(acctSessionId: string, tenantId: string): Promise<string> {
    const existing = await this.prisma.radiusSession.findFirst({
      where: { tenantId, acctSessionId },
      select: { id: true },
    });
    return existing?.id ?? `rad-${acctSessionId}`;
  }

  private mapServiceType(servicetype: string | null): "pppoe" | "hotspot" | null {
    const s = (servicetype ?? "").toLowerCase();
    if (s.includes("ppp")) return "pppoe";
    if (s.includes("hotspot") || s === "framed-user") return "hotspot";
    return null;
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
