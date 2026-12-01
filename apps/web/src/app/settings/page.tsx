"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface Settings {
  name: string; slug: string; plan: string; status: string;
  timezone: string; currency: string; language: string; taxRate: number;
  contactEmail?: string | null; contactPhone?: string | null; address?: string | null;
}

export default function SettingsPage() {
  const { user, loading, hasPermission } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const canWrite = hasPermission("tenant.settings.write") || user?.isSuperAdmin;

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) {
      apiRequest<Settings>("/settings").then(setForm).catch(() => setError("Failed to load settings"));
    }
  }, [user, loading, router]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true); setError(null); setSaved(false);
    try {
      await apiRequest("/settings", {
        method: "PATCH",
        body: JSON.stringify({
          name: form.name, timezone: form.timezone, currency: form.currency,
          language: form.language, taxRate: Number(form.taxRate),
          contactEmail: form.contactEmail || undefined,
          contactPhone: form.contactPhone || undefined,
          address: form.address || undefined,
        }),
      });
      setSaved(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Save failed"); }
    finally { setBusy(false); }
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Settings</h1>
        <p className="text-sm text-slate-500">Business profile, regional and tax configuration</p>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}
      {saved && <Card className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">Settings saved.</Card>}

      {!form ? (
        <Card className="p-8 text-center text-sm text-slate-500">{error ? "" : "Loading…"}</Card>
      ) : (
        <Card className="p-5">
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Business name</span>
                <input className={input} value={form.name} disabled={!canWrite} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Slug (portal URL)</span>
                <input className={input} value={form.slug} disabled />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Currency</span>
                <input className={input} value={form.currency} disabled={!canWrite} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} maxLength={3} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Timezone</span>
                <input className={input} value={form.timezone} disabled={!canWrite} onChange={(e) => setForm({ ...form, timezone: e.target.value })} placeholder="Africa/Accra" />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Tax rate (%)</span>
                <input className={input} type="number" step="0.01" min="0" value={form.taxRate} disabled={!canWrite} onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Language</span>
                <input className={input} value={form.language} disabled={!canWrite} onChange={(e) => setForm({ ...form, language: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Contact email</span>
                <input className={input} type="email" value={form.contactEmail ?? ""} disabled={!canWrite} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Contact phone</span>
                <input className={input} value={form.contactPhone ?? ""} disabled={!canWrite} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Address</span>
              <input className={input} value={form.address ?? ""} disabled={!canWrite} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </label>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>Plan: <strong>{form.plan}</strong></span>
              <span>Status: <strong>{form.status}</strong></span>
              {!canWrite && <span className="text-amber-600">(read-only — requires tenant.settings.write)</span>}
            </div>
            {canWrite && (
              <button type="submit" disabled={busy} className="rounded-lg bg-brand-teal-600 px-5 py-2 text-sm font-medium text-white disabled:opacity-50">
                {busy ? "Saving…" : "Save settings"}
              </button>
            )}
          </form>
        </Card>
      )}
    </div>
  );
}
