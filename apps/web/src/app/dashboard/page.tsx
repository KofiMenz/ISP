"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { StatCard } from "@/components/stat-card";
import { Card } from "@/components/ui/card";

interface DashboardStats {
  customers: { total: number; active: number; suspended: number };
  subscriptions: { active: number; pending: number; expired: number };
  routers: { total: number; online: number; offline: number };
  sessions: { activeRadius: number };
  revenue: { today: number; todayCount: number; month: number; monthCount: number; currency: string };
  outstanding: { amount: number };
  vouchers: { redeemedToday: number; redeemedThisMonth: number };
  expiringSubscriptions: number;
  recentEvents: { id: string; type: string; severity: string; message: string; createdAt: string }[];
}

interface RevenueReport { series: { date: string; total: number; count: number }[] }

const SEV_STYLE: Record<string, string> = {
  INFO: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  WARNING: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  CRITICAL: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([
        apiRequest<DashboardStats>("/dashboard/stats"),
        apiRequest<RevenueReport>("/reports/revenue?days=14").catch(() => null),
      ]);
      setStats(s);
      setRevenue(r);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (loading || (!stats && !error)) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading dashboard…</div>;
  }
  if (error) {
    return (
      <Card className="m-4 border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
        {error} — <button className="underline" onClick={refresh}>retry</button>
      </Card>
    );
  }
  if (!stats) return null;

  const cur = stats.revenue.currency;
  const maxRev = Math.max(1, ...(revenue?.series.map((d) => d.total) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Executive Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Live statistics — all figures from real records.</p>
        </div>
        <button
          onClick={refresh}
          disabled={refreshing}
          className="rounded-lg bg-brand-navy-900 px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50 dark:bg-brand-teal-600"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total subscribers" value={stats.customers.total} hint={`${stats.customers.active} active · ${stats.customers.suspended} suspended`} />
        <StatCard label="Active subscriptions" value={stats.subscriptions.active} hint={`${stats.subscriptions.pending} pending · ${stats.subscriptions.expired} expired`} />
        <StatCard label="Online sessions" value={stats.sessions.activeRadius} hint="RADIUS accounting" />
        <StatCard label="Routers online" value={`${stats.routers.online}/${stats.routers.total}`} hint={`${stats.routers.offline} offline`} />
        <StatCard label="Today's revenue" value={`${cur} ${stats.revenue.today.toFixed(2)}`} hint={`${stats.revenue.todayCount} payments`} />
        <StatCard label="Monthly revenue" value={`${cur} ${stats.revenue.month.toFixed(2)}`} hint={`${stats.revenue.monthCount} payments`} />
        <StatCard label="Outstanding" value={`${cur} ${stats.outstanding.amount.toFixed(2)}`} hint="Unpaid invoices" />
        <StatCard label="Vouchers redeemed" value={stats.vouchers.redeemedThisMonth} hint={`${stats.vouchers.redeemedToday} today · ${stats.expiringSubscriptions} subs expiring ≤3d`} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Revenue — last 14 days</h2>
          {revenue && revenue.series.length > 0 ? (
            <div className="mt-4 flex h-40 items-end gap-1">
              {revenue.series.map((d) => (
                <div key={d.date} className="group flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-brand-teal-500/80 transition group-hover:bg-brand-teal-500"
                    style={{ height: `${Math.max(4, (d.total / maxRev) * 100)}%` }}
                    title={`${d.date}: ${cur} ${d.total.toFixed(2)}`}
                  />
                  <span className="text-[9px] text-slate-400">{d.date.slice(5)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No payment data in this period.</p>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Recent network events</h2>
          <ul className="mt-3 space-y-2">
            {stats.recentEvents.length === 0 && <li className="text-sm text-slate-500">No events yet.</li>}
            {stats.recentEvents.map((ev) => (
              <li key={ev.id} className="flex items-start gap-2 text-sm">
                <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${SEV_STYLE[ev.severity] ?? SEV_STYLE.INFO}`}>{ev.severity}</span>
                <div className="min-w-0">
                  <p className="truncate text-slate-700 dark:text-slate-300">{ev.message}</p>
                  <p className="text-xs text-slate-400">{new Date(ev.createdAt).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
