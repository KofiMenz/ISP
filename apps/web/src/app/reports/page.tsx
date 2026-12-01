"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface RevenueReport { days: number; series: { date: string; total: number; count: number }[] }
interface GrowthReport { months: number; series: { month: string; count: number }[] }
interface VoucherReport { days: number; byStatus: { status: string; count: number }[]; redeemedInPeriod: number; revenueInPeriod: number }
interface OutstandingReport { count: number; totalOutstanding: number; items: { invoiceNumber: string; total: number; amountPaid: number; dueDate?: string | null; customer?: { fullName: string; customerCode: string } }[] }

export default function ReportsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [revenue, setRevenue] = useState<RevenueReport | null>(null);
  const [growth, setGrowth] = useState<GrowthReport | null>(null);
  const [vouchers, setVouchers] = useState<VoucherReport | null>(null);
  const [outstanding, setOutstanding] = useState<OutstandingReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, g, v, o] = await Promise.allSettled([
        apiRequest<RevenueReport>("/reports/revenue?days=30"),
        apiRequest<GrowthReport>("/reports/customers?months=12"),
        apiRequest<VoucherReport>("/reports/vouchers?days=30"),
        apiRequest<OutstandingReport>("/reports/outstanding"),
      ]);
      if (r.status === "fulfilled") setRevenue(r.value);
      if (g.status === "fulfilled") setGrowth(g.value);
      if (v.status === "fulfilled") setVouchers(v.value);
      if (o.status === "fulfilled") setOutstanding(o.value);
      if (r.status === "rejected") setError("Some reports failed to load (permission or API issue)");
    } catch { setError("Failed to load reports"); }
  }, []);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  const maxRev = Math.max(1, ...(revenue?.series.map((d) => d.total) ?? [1]));
  const maxGrowth = Math.max(1, ...(growth?.series.map((m) => m.count) ?? [1]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Reports & Analytics</h1>
        <p className="text-sm text-slate-500">Revenue, growth, voucher sales and outstanding balances.</p>
      </div>

      {error && <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{error}</Card>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Revenue — last 30 days</h2>
          {revenue && revenue.series.length > 0 ? (
            <div className="mt-4 flex h-36 items-end gap-0.5">
              {revenue.series.map((d) => (
                <div key={d.date} className="flex-1 rounded-t bg-brand-teal-500/80" style={{ height: `${Math.max(3, (d.total / maxRev) * 100)}%` }} title={`${d.date}: GHS ${d.total.toFixed(2)}`} />
              ))}
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">No data</p>}
          <p className="mt-2 text-xs text-slate-400">Total: GHS {(revenue?.series.reduce((s, d) => s + d.total, 0) ?? 0).toFixed(2)}</p>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Customer growth — 12 months</h2>
          {growth && growth.series.length > 0 ? (
            <div className="mt-4 flex h-36 items-end gap-1">
              {growth.series.map((m) => (
                <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                  <div className="w-full rounded-t bg-brand-navy-500/80 dark:bg-brand-teal-600/80" style={{ height: `${Math.max(4, (m.count / maxGrowth) * 100)}%` }} />
                  <span className="text-[9px] text-slate-400">{m.month.slice(5)}</span>
                </div>
              ))}
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">No data</p>}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="font-semibold">Voucher sales — 30 days</h2>
          {vouchers ? (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Redeemed in period</span><span className="font-semibold">{vouchers.redeemedInPeriod}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Revenue in period</span><span className="font-semibold">GHS {vouchers.revenueInPeriod.toFixed(2)}</span></div>
              <div className="mt-2 space-y-1">
                {vouchers.byStatus.map((s) => (
                  <div key={s.status} className="flex justify-between text-xs text-slate-500">
                    <span>{s.status}</span><span>{s.count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">No data</p>}
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Outstanding invoices</h2>
          {outstanding ? (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Unpaid invoices</span><span className="font-semibold">{outstanding.count}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Total outstanding</span><span className="font-semibold text-rose-600">GHS {outstanding.totalOutstanding.toFixed(2)}</span></div>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs">
                {outstanding.items.slice(0, 10).map((i) => (
                  <li key={i.invoiceNumber} className="flex justify-between">
                    <span className="font-mono">{i.invoiceNumber}</span>
                    <span>{i.customer?.fullName ?? "—"} · GHS {(Number(i.total) - Number(i.amountPaid)).toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">No data</p>}
        </Card>
      </div>
    </div>
  );
}
