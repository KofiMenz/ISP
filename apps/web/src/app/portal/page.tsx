"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const API = `${API_URL}/api/v1/portal`;

interface Pkg {
  id: string; name: string; description?: string; price: number; currency: string;
  durationMinutes?: number | null; dataLimitBytes?: number | null;
  downloadKbps?: number | null; uploadKbps?: number | null; deviceLimit: number; type: string;
}
interface PortalConfig {
  tenant: { name: string; slug: string; currency: string; contactPhone?: string | null; contactEmail?: string | null };
  packages: Pkg[];
}

function fmtBytes(b?: number | null) {
  if (!b) return "Unlimited data";
  if (b >= 1e9) return `${(b / 1e9).toFixed(1)} GB`;
  if (b >= 1e6) return `${(b / 1e6).toFixed(0)} MB`;
  return `${(b / 1e3).toFixed(0)} KB`;
}
function fmtDuration(m?: number | null) {
  if (!m) return "";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

function PortalInner() {
  const params = useSearchParams();
  const slug = params.get("tenant") ?? params.get("t") ?? "";
  const [cfg, setCfg] = useState<PortalConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"buy" | "voucher" | "register" | "status">("buy");
  const [phone, setPhone] = useState("");
  const [voucher, setVoucher] = useState("");
  const [reg, setReg] = useState({ fullName: "", phone: "", email: "" });
  const [buyPkg, setBuyPkg] = useState<Pkg | null>(null);
  const [method, setMethod] = useState("MOBILE_MONEY");
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!slug) { setError("Missing tenant. Open /portal?tenant=<slug>"); return; }
    fetch(`${API}/${slug}/config`).then(async (r) => {
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message ?? "Portal unavailable");
      setCfg(await r.json());
    }).catch((e) => setError(e.message));
  }, [slug]);

  async function call(path: string, body?: unknown) {
    setBusy(true); setResult(null);
    try {
      const res = await fetch(`${API}/${slug}${path}`, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message ?? "Request failed");
      setResult(JSON.stringify(data, null, 2));
      return data;
    } catch (e) {
      setResult(`Error: ${e instanceof Error ? e.message : e}`);
      return null;
    } finally { setBusy(false); }
  }

  if (error) return <div className="mx-auto max-w-md p-8 text-center text-red-600">{error}</div>;
  if (!cfg) return <div className="p-8 text-center text-slate-500">Loading portal…</div>;

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";
  const btn = "rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold text-navy-900 dark:text-white">{cfg.tenant.name}</h1>
        <p className="text-sm text-slate-500">WiFi & Internet Portal{cfg.tenant.contactPhone ? ` · ${cfg.tenant.contactPhone}` : ""}</p>
      </div>

      <div className="mb-4 flex gap-2">
        {([["buy", "Buy Internet"], ["voucher", "Voucher"], ["register", "Register"], ["status", "My Status"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${tab === k ? "bg-teal-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === "buy" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {cfg.packages.map((p) => (
            <div key={p.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <div className="font-semibold">{p.name}</div>
              <div className="text-2xl font-bold text-teal-600">{p.currency} {p.price}</div>
              <div className="mt-1 text-xs text-slate-500">
                {fmtDuration(p.durationMinutes)} {p.durationMinutes ? "· " : ""}{fmtBytes(p.dataLimitBytes)} · {p.deviceLimit} device{p.deviceLimit > 1 ? "s" : ""}
                {p.downloadKbps ? ` · ${Math.round(p.downloadKbps / 1000)}Mbps` : ""}
              </div>
              <button className={`${btn} mt-3 w-full`} onClick={() => { setBuyPkg(p); setPhone(""); }}>Select</button>
            </div>
          ))}
          {cfg.packages.length === 0 && <p className="text-sm text-slate-500">No packages available.</p>}
        </div>
      )}

      {tab === "voucher" && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <input className={input} placeholder="Voucher code (XXXX-XXXX-XXXX)" value={voucher} onChange={(e) => setVoucher(e.target.value.toUpperCase())} />
          <input className={input} placeholder="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button className={`${btn} w-full`} disabled={busy || voucher.length < 4}
            onClick={() => call("/vouchers/redeem", { code: voucher, phone: phone || undefined })}>Redeem Voucher</button>
        </div>
      )}

      {tab === "register" && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <input className={input} placeholder="Full name" value={reg.fullName} onChange={(e) => setReg({ ...reg, fullName: e.target.value })} />
          <input className={input} placeholder="Phone (e.g. 024XXXXXXX)" value={reg.phone} onChange={(e) => setReg({ ...reg, phone: e.target.value })} />
          <input className={input} placeholder="Email (optional)" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} />
          <button className={`${btn} w-full`} disabled={busy || !reg.fullName || reg.phone.length < 10}
            onClick={() => call("/register", reg)}>Register</button>
        </div>
      )}

      {tab === "status" && (
        <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <input className={input} placeholder="Your phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <button className={`${btn} w-full`} disabled={busy || phone.length < 10}
            onClick={async () => { const d = await call(`/status?phone=${encodeURIComponent(phone)}`); }}>
            Check Status
          </button>
        </div>
      )}

      {buyPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setBuyPkg(null)}>
          <div className="w-full max-w-sm rounded-xl bg-white p-5 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">{buyPkg.name} — {buyPkg.currency} {buyPkg.price}</h3>
            <input className={`${input} mt-3`} placeholder="Your phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <select className={`${input} mt-2`} value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="CARD">Card</option>
              <option value="CASH">Cash / Pay at office</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <button className={`${btn} mt-3 w-full`} disabled={busy || phone.length < 10}
              onClick={async () => {
                const d = await call("/purchase", { phone, packageId: buyPkg.id, method });
                if (d?.checkoutUrl) window.open(d.checkoutUrl, "_blank");
              }}>
              {busy ? "Processing…" : "Pay Now"}
            </button>
            <button className="mt-2 w-full text-sm text-slate-500" onClick={() => setBuyPkg(null)}>Cancel</button>
          </div>
        </div>
      )}

      {result && (
        <pre className="mt-4 overflow-auto rounded-lg bg-slate-100 p-3 text-xs dark:bg-slate-800">{result}</pre>
      )}
    </div>
  );
}

export default function PortalPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500">Loading…</div>}>
      <PortalInner />
    </Suspense>
  );
}
