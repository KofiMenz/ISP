"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { APP_NAME } from "@mindeye/shared";
import { resetPassword } from "@/lib/auth-client";

function ResetInner() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) { setError("Passwords do not match"); return; }
    if (password.length < 10) { setError("Password must be at least 10 characters"); return; }
    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
      setTimeout(() => router.replace("/login"), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      {!token ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
          Missing reset token. Use the link from your email.
        </p>
      ) : done ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
          Password updated. Redirecting to sign in…
        </p>
      ) : (
        <>
          <input type="password" required minLength={10} placeholder="New password (min 10 chars)" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          <input type="password" required placeholder="Confirm password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? "Updating…" : "Set new password"}</button>
        </>
      )}
      <p className="text-center text-xs text-slate-400">
        <Link href="/login" className="text-brand-teal-600 hover:underline">Back to sign in</Link>
      </p>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 dark:bg-slate-950">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{APP_NAME}</h1>
          <p className="mt-1 text-sm text-slate-500">Choose a new password</p>
        </div>
        <Suspense fallback={<div className="card p-6 text-sm text-slate-500">Loading…</div>}>
          <ResetInner />
        </Suspense>
      </div>
    </div>
  );
}
