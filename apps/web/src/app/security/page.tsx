"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface MfaSetup { secret: string; otpauthUrl: string; message: string }
interface Session { id: string; userAgent?: string | null; ipAddress?: string | null; createdAt: string; expiresAt: string }

export default function SecurityPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, me] = await Promise.allSettled([
        apiRequest<Session[]>("/auth/sessions"),
        apiRequest<{ mfaEnabled?: boolean }>("/auth/me"),
      ]);
      if (s.status === "fulfilled") setSessions(s.value);
      if (me.status === "fulfilled") setMfaEnabled(Boolean(me.value.mfaEnabled));
    } catch { /* non-fatal */ }
  }, []);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  async function beginSetup() {
    setBusy(true); setError(null); setNotice(null);
    try {
      const res = await apiRequest<MfaSetup>("/auth/mfa/setup", { method: "POST" });
      setSetup(res); setCode("");
      QRCode.toDataURL(res.otpauthUrl, { width: 180, margin: 1 })
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(null));
    } catch (e) { setError(e instanceof Error ? e.message : "Setup failed"); }
    finally { setBusy(false); }
  }

  async function enableMfa() {
    setBusy(true); setError(null);
    try {
      await apiRequest("/auth/mfa/enable", { method: "POST", body: JSON.stringify({ code }) });
      setMfaEnabled(true); setSetup(null); setCode(""); setNotice("Two-factor authentication enabled.");
    } catch (e) { setError(e instanceof Error ? e.message : "Invalid code"); }
    finally { setBusy(false); }
  }

  async function disableMfa() {
    setBusy(true); setError(null);
    try {
      await apiRequest("/auth/mfa/disable", { method: "POST", body: JSON.stringify({ code: disableCode }) });
      setMfaEnabled(false); setDisableCode(""); setNotice("Two-factor authentication disabled.");
    } catch (e) { setError(e instanceof Error ? e.message : "Invalid code"); }
    finally { setBusy(false); }
  }

  async function revoke(id: string) {
    try { await apiRequest(`/auth/sessions/${id}/revoke`, { method: "POST" }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : "Revoke failed"); }
  }

  async function revokeOthers() {
    try { await apiRequest("/auth/sessions/revoke-others", { method: "POST" }); await load(); setNotice("Other sessions signed out."); }
    catch (e) { alert(e instanceof Error ? e.message : "Failed"); }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Security</h1>
        <p className="text-sm text-slate-500">Two-factor authentication and active sessions</p>
      </div>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}
      {notice && <Card className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{notice}</Card>}

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-900 dark:text-white">Two-factor authentication</h2>
            <p className="text-sm text-slate-500">{mfaEnabled ? "Enabled — TOTP authenticator required at sign-in." : "Disabled — add an extra layer of account security."}</p>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${mfaEnabled ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"}`}>
            {mfaEnabled ? "ON" : "OFF"}
          </span>
        </div>

        {!mfaEnabled && !setup && (
          <button onClick={beginSetup} disabled={busy} className="btn-primary mt-4">Set up authenticator</button>
        )}

        {setup && (
          <div className="mt-4 space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            {qrDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt="TOTP QR code" className="mx-auto rounded-lg bg-white p-2" width={180} height={180} />
            )}
            <p className="text-sm text-slate-600 dark:text-slate-300">Scan with your authenticator app, or enter this key manually:</p>
            <code className="block break-all rounded bg-slate-100 p-2 text-xs dark:bg-slate-800">{setup.secret}</code>
            <details className="text-xs text-slate-500">
              <summary className="cursor-pointer">Show otpauth URL</summary>
              <code className="mt-1 block break-all">{setup.otpauthUrl}</code>
            </details>
            <div className="flex items-center gap-2">
              <input className="input max-w-[10rem] text-center tracking-[0.4em]" inputMode="numeric" maxLength={6}
                placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
              <button onClick={enableMfa} disabled={busy || code.length !== 6} className="rounded-lg bg-brand-teal-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                Verify &amp; enable
              </button>
              <button onClick={() => setSetup(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700">Cancel</button>
            </div>
          </div>
        )}

        {mfaEnabled && (
          <div className="mt-4 flex items-center gap-2">
            <input className="input max-w-[10rem] text-center tracking-[0.4em]" inputMode="numeric" maxLength={6}
              placeholder="Code" value={disableCode} onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))} />
            <button onClick={disableMfa} disabled={busy || disableCode.length !== 6} className="rounded-lg border border-rose-300 px-3 py-2 text-sm text-rose-600 disabled:opacity-50 dark:border-rose-800">
              Disable MFA
            </button>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-900 dark:text-white">Active sessions</h2>
          {sessions.length > 1 && (
            <button onClick={revokeOthers} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700">Sign out other sessions</button>
          )}
        </div>
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center justify-between py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate text-slate-700 dark:text-slate-200">{s.userAgent ?? "Unknown device"}</p>
                <p className="text-xs text-slate-400">{s.ipAddress ?? "—"} · since {new Date(s.createdAt).toLocaleString()}</p>
              </div>
              <button onClick={() => revoke(s.id)} className="ml-3 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700">Revoke</button>
            </li>
          ))}
          {sessions.length === 0 && <li className="py-4 text-sm text-slate-500">No active sessions</li>}
        </ul>
      </Card>
    </div>
  );
}
