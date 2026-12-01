"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest } from "@/lib/auth-client";
import { Card } from "@/components/ui/card";
import { PERMISSIONS } from "@mindeye/shared";
import { Layers, Printer, Search, Ticket } from "lucide-react";

interface Batch {
  id: string;
  name: string;
  totalCount: number;
  soldCount: number;
  price: string | null;
  currency: string;
  expiresAt: string | null;
  createdAt: string;
  _count: { vouchers: number };
  statusCounts: Record<string, number>;
}

interface Voucher {
  id: string;
  code: string;
  status: string;
  price: string | null;
  currency: string;
  createdAt: string;
  batch?: { id: string; name: string } | null;
  package?: { id: string; name: string } | null;
  customer?: { id: string; customerCode: string; fullName: string } | null;
}

interface VoucherList {
  data: Voucher[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface PkgOption { id: string; name: string; price: string; currency: string; isActive: boolean }

const STATUS_COLORS: Record<string, string> = {
  UNSOLD: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  SOLD: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  ACTIVATED: "bg-brand-teal-100 text-brand-teal-700 dark:bg-brand-teal-950 dark:text-brand-teal-300",
  REDEEMED: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  EXPIRED: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  CANCELLED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export default function VouchersPage() {
  const { hasPermission, user } = useAuth();
  const canWrite = hasPermission(PERMISSIONS.VOUCHERS_WRITE);
  const canPrint = hasPermission(PERMISSIONS.VOUCHERS_PRINT);

  const [batches, setBatches] = useState<Batch[]>([]);
  const [packages, setPackages] = useState<PkgOption[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [meta, setMeta] = useState<VoucherList["meta"] | null>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [batchFilter, setBatchFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showGen, setShowGen] = useState(false);
  const [genForm, setGenForm] = useState({ count: "100", packageId: "", batchName: "", price: "", currency: "GHS" });
  const [genError, setGenError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const loadBatches = useCallback(async () => {
    try {
      const [b, p] = await Promise.all([
        apiRequest<Batch[]>("/vouchers/batches"),
        apiRequest<{ data: PkgOption[] }>("/packages?limit=100&isActive=true").catch(() => ({ data: [] as PkgOption[] })),
      ]);
      setBatches(b);
      setPackages(p.data);
    } catch { /* non-fatal */ }
  }, []);

  const loadVouchers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "50" });
      if (status) params.set("status", status);
      if (batchFilter) params.set("batchId", batchFilter);
      if (search) params.set("search", search);
      const res = await apiRequest<VoucherList>(`/vouchers?${params}`);
      setVouchers(res.data);
      setMeta(res.meta);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load vouchers");
    } finally {
      setLoading(false);
    }
  }, [page, status, batchFilter, search]);

  useEffect(() => { void loadBatches(); }, [loadBatches]);
  useEffect(() => {
    const t = setTimeout(loadVouchers, search ? 350 : 0);
    return () => clearTimeout(t);
  }, [loadVouchers, search]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      await apiRequest("/vouchers/generate", {
        method: "POST",
        body: JSON.stringify({
          count: Number(genForm.count),
          packageId: genForm.packageId || undefined,
          batchName: genForm.batchName || undefined,
          price: genForm.price ? Number(genForm.price) : undefined,
          currency: genForm.currency,
        }),
      });
      setShowGen(false);
      setGenForm({ count: "100", packageId: "", batchName: "", price: "", currency: "GHS" });
      await Promise.all([loadBatches(), loadVouchers()]);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function cancelVoucher(id: string) {
    if (!confirm("Cancel this voucher?")) return;
    try {
      await apiRequest(`/vouchers/${id}/cancel`, { method: "POST", body: "{}" });
      await loadVouchers();
      await loadBatches();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed");
    }
  }

  function exportCsv(batchId?: string) {
    const params = batchId ? `?batchId=${batchId}` : "";
    window.open(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"}/api/v1/vouchers/export${params}`, "_blank");
  }

  if (!user) {
    return <Card className="p-8 text-center text-sm text-slate-500">Sign in to manage vouchers. <a className="text-brand-teal-600 underline" href="/login">Login</a></Card>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Vouchers</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{batches.length} batches</p>
        </div>
        {canWrite && (
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={() => exportCsv()}>
              Export CSV
            </button>
            <button className="btn-primary" onClick={() => setShowGen((v) => !v)}>
              <Ticket className="h-4 w-4" /> Generate vouchers
            </button>
          </div>
        )}
      </div>

      {showGen && canWrite && (
        <Card className="p-5">
          <h2 className="mb-4 text-base font-semibold">Generate voucher batch</h2>
          <form onSubmit={generate} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input className="input" type="number" min="1" max="5000" required placeholder="Count *"
              value={genForm.count} onChange={(e) => setGenForm({ ...genForm, count: e.target.value })} />
            <select className="input" value={genForm.packageId}
              onChange={(e) => setGenForm({ ...genForm, packageId: e.target.value })}>
              <option value="">No package (assign later)</option>
              {packages.map((p) => <option key={p.id} value={p.id}>{p.name} — {Number(p.price)} {p.currency}</option>)}
            </select>
            <input className="input" placeholder="Batch name" value={genForm.batchName}
              onChange={(e) => setGenForm({ ...genForm, batchName: e.target.value })} />
            <input className="input" type="number" step="0.01" min="0" placeholder="Price (optional override)"
              value={genForm.price} onChange={(e) => setGenForm({ ...genForm, price: e.target.value })} />
            <input className="input" placeholder="Currency" maxLength={3} value={genForm.currency}
              onChange={(e) => setGenForm({ ...genForm, currency: e.target.value.toUpperCase() })} />
            {genError && <p className="text-sm text-rose-600 sm:col-span-3">{genError}</p>}
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" className="btn-primary" disabled={generating}>
                {generating ? "Generating…" : "Generate"}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setShowGen(false)}>Cancel</button>
            </div>
          </form>
        </Card>
      )}

      {batches.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {batches.slice(0, 6).map((b) => (
            <Card key={b.id} className="p-4">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{b.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {b._count.vouchers} vouchers · {b.soldCount} sold
                    {b.price ? ` · ${Number(b.price)} ${b.currency} each` : ""}
                  </p>
                </div>
                <Layers className="h-4 w-4 text-slate-400" />
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {Object.entries(b.statusCounts).map(([s, n]) => (
                  <span key={s} className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_COLORS[s] ?? ""}`}>
                    {s} {n}
                  </span>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <button className="text-xs text-brand-teal-600 hover:underline"
                  onClick={() => { setBatchFilter(b.id); setPage(1); }}>
                  View vouchers
                </button>
                {canPrint && (
                  <a className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700"
                    href={`/vouchers/print?batch=${b.id}`} target="_blank" rel="noreferrer">
                    <Printer className="h-3 w-3" /> Print sheet
                  </a>
                )}
                <button className="text-xs text-slate-500 hover:underline" onClick={() => exportCsv(b.id)}>
                  CSV
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card className="p-4">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Search voucher code…" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select className="input w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {["UNSOLD", "SOLD", "ACTIVATED", "REDEEMED", "EXPIRED", "CANCELLED"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="input w-48" value={batchFilter} onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }}>
            <option value="">All batches</option>
            {batches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading…</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-rose-600">{error}</p>
        ) : vouchers.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No vouchers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 pr-4">Code</th>
                  <th className="pb-2 pr-4">Package</th>
                  <th className="pb-2 pr-4">Batch</th>
                  <th className="pb-2 pr-4">Customer</th>
                  <th className="pb-2 pr-4">Price</th>
                  <th className="pb-2 pr-4">Status</th>
                  <th className="pb-2 pr-4">Created</th>
                  {canWrite && <th className="pb-2" />}
                </tr>
              </thead>
              <tbody>
                {vouchers.map((v) => (
                  <tr key={v.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800/60">
                    <td className="py-2 pr-4 font-mono text-xs">{v.code}</td>
                    <td className="py-2 pr-4 text-slate-600 dark:text-slate-300">{v.package?.name ?? "—"}</td>
                    <td className="py-2 pr-4 text-slate-500">{v.batch?.name ?? "—"}</td>
                    <td className="py-2 pr-4 text-slate-500">{v.customer?.fullName ?? "—"}</td>
                    <td className="py-2 pr-4 text-slate-500">{v.price ? `${Number(v.price)} ${v.currency}` : "—"}</td>
                    <td className="py-2 pr-4">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[v.status] ?? ""}`}>{v.status}</span>
                    </td>
                    <td className="py-2 pr-4 text-slate-500">{new Date(v.createdAt).toLocaleDateString()}</td>
                    {canWrite && (
                      <td className="py-2 text-right">
                        {["UNSOLD", "SOLD"].includes(v.status) && (
                          <button className="text-xs text-rose-500 hover:underline" onClick={() => cancelVoucher(v.id)}>Cancel</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {meta && meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
            <span>Page {meta.page} of {meta.totalPages}</span>
            <div className="flex gap-2">
              <button className="btn-secondary !px-3 !py-1 text-xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
              <button className="btn-secondary !px-3 !py-1 text-xs" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
