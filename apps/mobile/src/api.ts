const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000";
const API = `${API_URL}/api/v1`;

let accessToken: string | null = null;

export function setToken(t: string | null) { accessToken = t; }
export function getToken() { return accessToken; }

async function req<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: opts.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(opts.auth !== false && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { message?: string }).message ?? `HTTP ${res.status}`);
  return data as T;
}

export interface AuthUser {
  userId: string; email: string; tenantId: string | null;
  permissions: string[]; roles: string[]; isSuperAdmin: boolean;
}

export const api = {
  login: (email: string, password: string) =>
    req<{ accessToken: string; user: AuthUser }>("/auth/login", { method: "POST", body: { email, password }, auth: false }),
  me: () => req<AuthUser>("/auth/me"),
  dashboard: () => req<Record<string, unknown>>("/dashboard/stats"),
  customers: (search?: string) =>
    req<{ items: unknown[] }>(`/customers?pageSize=50${search ? `&search=${encodeURIComponent(search)}` : ""}`),
  vouchers: () => req<{ items: unknown[] }>("/vouchers?pageSize=50"),
  redeemVoucher: (code: string) =>
    req("/vouchers/redeem", { method: "POST", body: { code } }),
  sessions: () => req<{ items: unknown[] }>("/sessions"),
  routers: () => req<{ items: unknown[] }>("/routers"),
};
