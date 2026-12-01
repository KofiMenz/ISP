"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/auth-client";
import { useAuth } from "@/components/auth-provider";
import { Card } from "@/components/ui/card";

interface StaffUser {
  id: string; email: string; fullName: string; phone?: string | null;
  status: string; isSuperAdmin: boolean; lastLoginAt?: string | null;
  createdAt: string; roles: string[];
}
interface Role { id: string; name: string }
interface ListResp<T> { data: T[]; meta: { page: number; limit: number; total: number; totalPages: number } }

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  SUSPENDED: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  INVITED: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
};

export default function StaffPage() {
  const { user, loading, hasPermission } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [resetFor, setResetFor] = useState<StaffUser | null>(null);

  const canWrite = hasPermission("staff.write") || hasPermission("staff:write") || user?.isSuperAdmin;

  const load = useCallback(async () => {
    try {
      const [u, r] = await Promise.allSettled([
        apiRequest<ListResp<StaffUser>>(`/users?page=${page}&limit=20${search ? `&search=${encodeURIComponent(search)}` : ""}`),
        apiRequest<Role[]>("/roles"),
      ]);
      if (u.status === "fulfilled") { setUsers(u.value.data); setTotal(u.value.meta.total); }
      if (r.status === "fulfilled") setRoles(r.value);
      setError(u.status === "rejected" ? "Failed to load staff" : null);
    } catch { setError("Failed to load"); }
  }, [page, search]);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (user) void load();
  }, [user, loading, router, load]);

  async function suspend(u: StaffUser) {
    setBusy(u.id);
    try {
      if (u.status === "SUSPENDED") {
        await apiRequest(`/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ status: "ACTIVE" }) });
      } else {
        await apiRequest(`/users/${u.id}/suspend`, { method: "POST" });
      }
      await load();
    } catch (e) { alert(e instanceof Error ? e.message : "Update failed"); }
    finally { setBusy(null); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Staff</h1>
          <p className="text-sm text-slate-500">{total} staff accounts</p>
        </div>
        {canWrite && <button onClick={() => setShowAdd(true)} className="rounded-lg bg-brand-teal-600 px-4 py-2 text-sm font-medium text-white">+ Add staff</button>}
      </div>

      <input
        className="input max-w-sm"
        placeholder="Search name or email…"
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
      />

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Roles</th><th className="px-4 py-3">Last login</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-medium">{u.fullName}{u.isSuperAdmin && <span className="ml-2 rounded bg-brand-navy-900 px-1.5 py-0.5 text-[10px] text-white">SUPER</span>}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{u.roles.join(", ") || "—"}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "never"}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[u.status] ?? ""}`}>{u.status}</span></td>
                <td className="px-4 py-3">
                  {canWrite && !u.isSuperAdmin && (
                    <div className="flex gap-2">
                      <button onClick={() => suspend(u)} disabled={busy === u.id} className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700">
                        {u.status === "SUSPENDED" ? "Activate" : "Suspend"}
                      </button>
                      <button onClick={() => setResetFor(u)} className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700">Reset pw</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {users.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">No staff found</td></tr>}
          </tbody>
        </table>
      </Card>

      {total > 20 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">Page {page} of {Math.ceil(total / 20)}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border border-slate-300 px-3 py-1 dark:border-slate-700 disabled:opacity-40">Prev</button>
            <button disabled={page * 20 >= total} onClick={() => setPage(page + 1)} className="rounded border border-slate-300 px-3 py-1 dark:border-slate-700 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      {showAdd && <AddStaffModal roles={roles} onClose={() => setShowAdd(false)} onCreated={() => { setShowAdd(false); void load(); }} />}
      {resetFor && <ResetPwModal user={resetFor} onClose={() => setResetFor(null)} onDone={() => { setResetFor(null); void load(); }} />}
    </div>
  );
}

function AddStaffModal({ roles, onClose, onCreated }: { roles: Role[]; onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({ email: "", fullName: "", phone: "", password: "", role: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assignable = roles.filter((r) => !/SUPER/i.test(r.name));

  async function submit() {
    setBusy(true); setError(null);
    try {
      await apiRequest("/users", {
        method: "POST",
        body: JSON.stringify({
          email: form.email, fullName: form.fullName, password: form.password,
          phone: form.phone || undefined, roles: [form.role || assignable[0]?.name].filter(Boolean),
        }),
      });
      onCreated();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  }

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <Card className="w-full max-w-md p-5">
        <div onClick={(e) => e.stopPropagation()}>
          <h2 className="text-lg font-semibold">Add staff member</h2>
          <div className="mt-4 space-y-3">
            <input className={input} placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            <input className={input} type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <input className={input} placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <input className={input} type="password" placeholder="Temporary password (min 10 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="">Select role…</option>
              {assignable.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
            </select>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <button onClick={submit} disabled={busy || !form.email || !form.fullName || form.password.length < 10 || !form.role} className="flex-1 rounded-lg bg-brand-teal-600 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Creating…" : "Create"}</button>
              <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ResetPwModal({ user, onClose, onDone }: { user: StaffUser; onClose: () => void; onDone: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true); setError(null);
    try {
      await apiRequest(`/users/${user.id}/reset-password`, { method: "POST", body: JSON.stringify({ newPassword: pw }) });
      onDone();
    } catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <Card className="w-full max-w-sm p-5">
        <div onClick={(e) => e.stopPropagation()}>
          <h2 className="text-lg font-semibold">Reset password — {user.fullName}</h2>
          <input className="input mt-4" type="password" placeholder="New password (min 10 chars)" value={pw} onChange={(e) => setPw(e.target.value)} />
          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
          <div className="mt-4 flex gap-2">
            <button onClick={submit} disabled={busy || pw.length < 10} className="flex-1 rounded-lg bg-brand-teal-600 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Resetting…" : "Reset"}</button>
            <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
          </div>
        </div>
      </Card>
    </div>
  );
}
