import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import { RoutersService } from "../routers/routers.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

/**
 * Executive dashboard stats + reports + scheduled router health sweep.
 * All numbers come from real DB aggregates — no fabricated metrics.
 */
@Injectable()
export class MonitoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MonitoringService.name);
  private timer?: NodeJS.Timeout;
  private sweeping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly routers: RoutersService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const enabled = this.config.get<string>("MONITORING_SWEEP_ENABLED", "true") !== "false";
    if (!enabled) return;
    const minutes = Number(this.config.get<string>("MONITOR_INTERVAL_MINUTES", "5"));
    const ms = Math.max(1, minutes) * 60_000;
    this.timer = setInterval(() => void this.healthSweep(), ms);
    this.timer.unref();
    this.logger.log(`Router health sweep every ${minutes}m`);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Scheduled sweep: health-check every non-deleted router, once per interval. */
  async healthSweep() {
    if (this.sweeping) return { skipped: true };
    this.sweeping = true;
    try {
      const tenants = await this.prisma.tenant.findMany({
        where: { deletedAt: null, status: { not: "SUSPENDED" } },
        select: { id: true },
      });
      let checked = 0;
      for (const t of tenants) {
        const routers = await this.prisma.router.findMany({
          where: { tenantId: t.id, deletedAt: null },
          select: { id: true },
        });
        const actor: AuthPrincipal = {
          userId: "system",
          tenantId: t.id,
          email: "monitoring@system",
          isSuperAdmin: false,
          permissions: [],
          roles: ["NETWORK_ENGINEER"],
        };
        for (const r of routers) {
          try {
            await this.routers.check(r.id, actor);
            checked++;
          } catch (err) {
            this.logger.warn(`Health check failed for router ${r.id}: ${err}`);
          }
        }
      }
      return { checked };
    } finally {
      this.sweeping = false;
    }
  }

  // ---------- Dashboard ----------

  async dashboard(tenantId: string) {
    const now = new Date();
    const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      customersByStatus, subsByStatus, routersByStatus, activeSessions,
      revenueToday, revenueMonth, outstanding, voucherSalesToday, voucherSalesMonth,
      recentEvents, expiringSubs,
    ] = await Promise.all([
      this.prisma.customer.groupBy({ by: ["status"], where: { tenantId, deletedAt: null }, _count: true }),
      this.prisma.subscription.groupBy({ by: ["status"], where: { tenantId }, _count: true }),
      this.prisma.router.groupBy({ by: ["status"], where: { tenantId, deletedAt: null }, _count: true }),
      this.prisma.radiusSession.count({ where: { tenantId, stoppedAt: null } }),
      this.prisma.payment.aggregate({
        where: { tenantId, status: "SUCCESS", paidAt: { gte: dayStart } },
        _sum: { amount: true }, _count: true,
      }),
      this.prisma.payment.aggregate({
        where: { tenantId, status: "SUCCESS", paidAt: { gte: monthStart } },
        _sum: { amount: true }, _count: true,
      }),
      this.prisma.invoice.aggregate({
        where: { tenantId, status: { in: ["ISSUED", "PARTIALLY_PAID"] } },
        _sum: { total: true, amountPaid: true },
      }),
      this.prisma.voucher.count({ where: { tenantId, status: "REDEEMED", redeemedAt: { gte: dayStart } } }),
      this.prisma.voucher.count({ where: { tenantId, status: "REDEEMED", redeemedAt: { gte: monthStart } } }),
      this.prisma.networkEvent.findMany({
        where: { tenantId }, orderBy: { createdAt: "desc" }, take: 10,
      }),
      this.prisma.subscription.count({
        where: { tenantId, status: "ACTIVE", expiresAt: { gte: now, lte: new Date(now.getTime() + 3 * 86400_000) } },
      }),
    ]);

    const count = (rows: { status: string; _count: number }[], s: string) =>
      rows.find((r) => r.status === s)?._count ?? 0;

    return {
      customers: {
        total: customersByStatus.reduce((s, r) => s + r._count, 0),
        active: count(customersByStatus as never, "ACTIVE"),
        suspended: count(customersByStatus as never, "SUSPENDED"),
      },
      subscriptions: {
        active: count(subsByStatus as never, "ACTIVE"),
        pending: count(subsByStatus as never, "PENDING"),
        expired: count(subsByStatus as never, "EXPIRED"),
      },
      routers: {
        total: routersByStatus.reduce((s, r) => s + r._count, 0),
        online: count(routersByStatus as never, "ONLINE"),
        offline: count(routersByStatus as never, "OFFLINE"),
      },
      sessions: { activeRadius: activeSessions },
      revenue: {
        today: Number(revenueToday._sum.amount ?? 0),
        todayCount: revenueToday._count,
        month: Number(revenueMonth._sum.amount ?? 0),
        monthCount: revenueMonth._count,
        currency: "GHS",
      },
      outstanding: {
        amount: Number(outstanding._sum.total ?? 0) - Number(outstanding._sum.amountPaid ?? 0),
      },
      vouchers: { redeemedToday: voucherSalesToday, redeemedThisMonth: voucherSalesMonth },
      expiringSubscriptions: expiringSubs,
      recentEvents,
    };
  }

  // ---------- Reports ----------

  /** Revenue aggregated per day for a period. */
  async revenueReport(tenantId: string, days = 30) {
    const since = new Date(Date.now() - days * 86400_000);
    const payments = await this.prisma.payment.findMany({
      where: { tenantId, status: "SUCCESS", paidAt: { gte: since } },
      select: { amount: true, paidAt: true, method: true, currency: true },
      orderBy: { paidAt: "asc" },
    });
    const byDay = new Map<string, { date: string; total: number; count: number }>();
    for (const p of payments) {
      const d = (p.paidAt ?? new Date()).toISOString().slice(0, 10);
      const row = byDay.get(d) ?? { date: d, total: 0, count: 0 };
      row.total += Number(p.amount);
      row.count += 1;
      byDay.set(d, row);
    }
    return { days, currency: "GHS", series: [...byDay.values()] };
  }

  /** Customer growth per month. */
  async customerGrowthReport(tenantId: string, months = 12) {
    const since = new Date();
    since.setMonth(since.getMonth() - months);
    const customers = await this.prisma.customer.findMany({
      where: { tenantId, deletedAt: null, createdAt: { gte: since } },
      select: { createdAt: true },
    });
    const byMonth = new Map<string, number>();
    for (const c of customers) {
      const m = c.createdAt.toISOString().slice(0, 7);
      byMonth.set(m, (byMonth.get(m) ?? 0) + 1);
    }
    return { months, series: [...byMonth.entries()].map(([month, count]) => ({ month, count })) };
  }

  /** Voucher sales per batch/period. */
  async voucherReport(tenantId: string, days = 30) {
    const since = new Date(Date.now() - days * 86400_000);
    const [byStatus, recent] = await Promise.all([
      this.prisma.voucher.groupBy({
        by: ["status"],
        where: { tenantId },
        _count: true,
      }),
      this.prisma.voucher.findMany({
        where: { tenantId, status: "REDEEMED", redeemedAt: { gte: since } },
        select: { price: true, redeemedAt: true },
        orderBy: { redeemedAt: "asc" },
      }),
    ]);
    const revenue = recent.reduce((s, v) => s + Number(v.price ?? 0), 0);
    return {
      days,
      byStatus: byStatus.map((r) => ({ status: r.status, count: r._count })),
      redeemedInPeriod: recent.length,
      revenueInPeriod: revenue,
    };
  }

  /** Outstanding invoices aging. */
  async outstandingReport(tenantId: string) {
    const invoices = await this.prisma.invoice.findMany({
      where: { tenantId, status: { in: ["ISSUED", "PARTIALLY_PAID"] } },
      select: { invoiceNumber: true, total: true, amountPaid: true, dueDate: true, customer: { select: { fullName: true, customerCode: true } } },
      orderBy: { dueDate: "asc" },
      take: 200,
    });
    return {
      count: invoices.length,
      totalOutstanding: invoices.reduce((s, i) => s + (Number(i.total) - Number(i.amountPaid)), 0),
      items: invoices,
    };
  }

  // ---------- Events ----------

  async events(tenantId: string, q?: { severity?: string; unacked?: boolean; page?: number }) {
    const page = Math.max(1, q?.page ?? 1);
    const where: Prisma.NetworkEventWhereInput = {
      tenantId,
      ...(q?.severity ? { severity: q.severity as never } : {}),
      ...(q?.unacked ? { acknowledgedAt: null } : {}),
    };
    const [items, total, unacked] = await Promise.all([
      this.prisma.networkEvent.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * 50, take: 50 }),
      this.prisma.networkEvent.count({ where }),
      this.prisma.networkEvent.count({ where: { tenantId, acknowledgedAt: null } }),
    ]);
    return { items, total, page, unacked, totalPages: Math.ceil(total / 50) };
  }

  async acknowledgeEvent(tenantId: string, id: string, userId: string) {
    const event = await this.prisma.networkEvent.findFirst({ where: { id, tenantId } });
    if (!event) throw new Error("Event not found");
    return this.prisma.networkEvent.update({
      where: { id },
      data: { acknowledgedAt: new Date(), acknowledgedById: userId },
    });
  }
}
