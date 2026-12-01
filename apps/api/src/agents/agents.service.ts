import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AgentStatus, CommissionStatus, Prisma, TransactionType, WalletOwnerType } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

/** Agents, resellers, commissions & wallets. Agent scoping: agents only ever
 *  see their own records — enforced by filtering on actor.agentId. */
@Injectable()
export class AgentsService {
  constructor(private readonly prisma: PrismaService) {}

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }

  // ---------- Agents ----------

  async listAgents(tenantId: string, q?: { status?: AgentStatus; search?: string }) {
    return this.prisma.agent.findMany({
      where: {
        tenantId,
        ...(q?.status ? { status: q.status } : {}),
        ...(q?.search
          ? { OR: [{ name: { contains: q.search, mode: "insensitive" } }, { phone: { contains: q.search } }] }
          : {}),
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async createAgent(tenantId: string, dto: { name: string; phone: string; email?: string; commissionRate?: number }, actor: AuthPrincipal) {
    const agent = await this.prisma.agent.create({
      data: {
        tenantId,
        name: dto.name,
        phone: dto.phone,
        email: dto.email,
        commissionRate: dto.commissionRate,
      },
    });
    await this.prisma.wallet.upsert({
      where: { tenantId_ownerType_ownerId: { tenantId, ownerType: WalletOwnerType.AGENT, ownerId: agent.id } },
      create: { tenantId, ownerType: WalletOwnerType.AGENT, ownerId: agent.id },
      update: {},
    });
    await this.audit(tenantId, actor, "agent.create", agent.id);
    return agent;
  }

  async updateAgent(tenantId: string, id: string, dto: { name?: string; phone?: string; email?: string; status?: AgentStatus; commissionRate?: number }, actor: AuthPrincipal) {
    const agent = await this.prisma.agent.findFirst({ where: { id, tenantId } });
    if (!agent) throw new NotFoundException("Agent not found");
    const updated = await this.prisma.agent.update({ where: { id }, data: dto });
    await this.audit(tenantId, actor, "agent.update", id, { status: dto.status });
    return updated;
  }

  // ---------- Resellers ----------

  async listResellers(tenantId: string) {
    return this.prisma.reseller.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } });
  }

  async createReseller(tenantId: string, dto: { name: string; phone: string; email?: string; businessName?: string; commissionRate?: number }, actor: AuthPrincipal) {
    const reseller = await this.prisma.reseller.create({
      data: { tenantId, ...dto },
    });
    await this.prisma.wallet.upsert({
      where: { tenantId_ownerType_ownerId: { tenantId, ownerType: WalletOwnerType.RESELLER, ownerId: reseller.id } },
      create: { tenantId, ownerType: WalletOwnerType.RESELLER, ownerId: reseller.id },
      update: {},
    });
    await this.audit(tenantId, actor, "reseller.create", reseller.id);
    return reseller;
  }

  // ---------- Wallets ----------

  async wallet(tenantId: string, ownerType: WalletOwnerType, ownerId: string) {
    return this.prisma.wallet.findUnique({
      where: { tenantId_ownerType_ownerId: { tenantId, ownerType, ownerId } },
    });
  }

  /** Staff wallet top-up / adjustment (positive or negative delta). */
  async adjustWallet(tenantId: string, ownerType: WalletOwnerType, ownerId: string, delta: number, reason: string, actor: AuthPrincipal) {
    if (!reason) throw new BadRequestException("Reason required for wallet adjustment");
    const wallet = await this.prisma.wallet.upsert({
      where: { tenantId_ownerType_ownerId: { tenantId, ownerType, ownerId } },
      create: { tenantId, ownerType, ownerId, balance: delta },
      update: { balance: { increment: delta } },
    });
    if (Number(wallet.balance) < 0) {
      await this.prisma.wallet.update({ where: { id: wallet.id }, data: { balance: { decrement: delta } } });
      throw new BadRequestException("Adjustment would make balance negative");
    }
    await this.audit(tenantId, actor, "wallet.adjust", wallet.id, { delta, reason });
    return wallet;
  }

  // ---------- Commissions ----------

  /** Record a voucher/package sale by an agent → Transaction + Commission + wallet credit pending settlement. */
  async recordSale(tenantId: string, agentId: string, amount: number, description: string, actor?: AuthPrincipal | null) {
    const agent = await this.prisma.agent.findFirst({ where: { id: agentId, tenantId, status: AgentStatus.ACTIVE } });
    if (!agent) throw new NotFoundException("Active agent not found");

    const rate = agent.commissionRate != null ? Number(agent.commissionRate) : null;
    const commissionAmount = rate != null ? +(amount * rate / 100).toFixed(2) : 0;

    const [transaction, commission] = await this.prisma.$transaction(async (tx) => {
      const t = await tx.transaction.create({
        data: {
          tenantId,
          type: TransactionType.PAYMENT,
          agentId,
          amount,
          currency: "GHS",
          description,
          reference: `SALE-${Date.now().toString(36).toUpperCase()}`,
        },
      });
      const c = commissionAmount > 0
        ? await tx.commission.create({
            data: { tenantId, agentId, transactionId: t.id, amount: commissionAmount, status: CommissionStatus.PENDING },
          })
        : null;
      return [t, c];
    });
    await this.audit(tenantId, actor ?? undefined, "agent.sale", agentId, { amount, commission: commissionAmount });
    return { transaction, commission };
  }

  async listCommissions(tenantId: string, q?: { agentId?: string; status?: CommissionStatus }) {
    return this.prisma.commission.findMany({
      where: { tenantId, ...(q?.agentId ? { agentId: q.agentId } : {}), ...(q?.status ? { status: q.status } : {}) },
      include: { agent: { select: { name: true, phone: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  /** Approve → credit agent wallet → mark SETTLED. */
  async settleCommission(tenantId: string, id: string, actor: AuthPrincipal) {
    const commission = await this.prisma.commission.findFirst({ where: { id, tenantId } });
    if (!commission) throw new NotFoundException("Commission not found");
    if (commission.status === CommissionStatus.SETTLED) return commission;
    if (commission.status === CommissionStatus.CANCELLED) {
      throw new BadRequestException("Cancelled commissions cannot be settled");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { tenantId_ownerType_ownerId: { tenantId, ownerType: WalletOwnerType.AGENT, ownerId: commission.agentId } },
        create: { tenantId, ownerType: WalletOwnerType.AGENT, ownerId: commission.agentId, balance: commission.amount },
        update: { balance: { increment: commission.amount } },
      });
      return tx.commission.update({
        where: { id },
        data: { status: CommissionStatus.SETTLED, settledAt: new Date() },
      });
    });
    await this.audit(tenantId, actor, "commission.settle", id, { amount: commission.amount });
    return updated;
  }

  /** Agent self-service view — scoped to the agent linked to the user. */
  async myStats(actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const agent = await this.prisma.agent.findFirst({ where: { tenantId, userId: actor.userId } });
    if (!agent) throw new NotFoundException("No agent profile linked to this user");
    const [commissions, wallet, sales] = await Promise.all([
      this.prisma.commission.findMany({ where: { tenantId, agentId: agent.id }, orderBy: { createdAt: "desc" }, take: 50 }),
      this.wallet(tenantId, WalletOwnerType.AGENT, agent.id),
      this.prisma.transaction.aggregate({
        where: { tenantId, agentId: agent.id },
        _sum: { amount: true },
        _count: true,
      }),
    ]);
    return { agent, wallet, commissions, totalSales: Number(sales._sum.amount ?? 0), saleCount: sales._count };
  }

  private async audit(tenantId: string, actor: AuthPrincipal | undefined, action: string, entityId: string, metadata?: Prisma.InputJsonValue) {
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor?.userId ?? null,
        action,
        entityType: "Agent",
        entityId,
        metadata: metadata ?? undefined,
      },
    });
  }
}
