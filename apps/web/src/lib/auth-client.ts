"use client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const TOKEN_KEY = "mindeye_access_token";
const REFRESH_KEY = "mindeye_refresh_token";

export interface AuthUser {
  id: string;
  email: string;
  tenantId: string | null;
  isSuperAdmin: boolean;
  roles: string[];
  permissions: string[];
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function setRefreshToken(token: string | null) {
  if (token) localStorage.setItem(REFRESH_KEY, token);
  else localStorage.removeItem(REFRESH_KEY);
}

export function setAccessToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401 && path !== "/auth/login" && path !== "/auth/refresh") {
    // Try silent refresh once
    const refreshed = await refreshSession();
    if (refreshed) return request<T>(path, init);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function downloadFile(path: string, filename: string) {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function login(email: string, password: string, mfaCode?: string) {
  const data = await request<{ user: AuthUser; accessToken: string; refreshToken?: string }>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, ...(mfaCode ? { mfaCode } : {}) }),
  });
  setAccessToken(data.accessToken);
  if (data.refreshToken) setRefreshToken(data.refreshToken);
  return data.user;
}

export async function forgotPassword(email: string) {
  return request<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, newPassword: string) {
  return request<{ success: boolean }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function refreshSession(): Promise<boolean> {
  try {
    const data = await request<{ accessToken: string; refreshToken?: string }>("/auth/refresh", {
      method: "POST",
      body: JSON.stringify({ refreshToken: getRefreshToken() ?? undefined }),
    });
    setAccessToken(data.accessToken);
    if (data.refreshToken) setRefreshToken(data.refreshToken);
    return true;
  } catch {
    setAccessToken(null);
    setRefreshToken(null);
    return false;
  }
}

export async function logout() {
  try {
    await request("/auth/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken: getRefreshToken() ?? undefined }),
    });
  } finally {
    setAccessToken(null);
    setRefreshToken(null);
  }
}

export async function fetchMe(): Promise<AuthUser | null> {
  try {
    return await request<AuthUser>("/auth/me");
  } catch {
    return null;
  }
}

export { request as apiRequest };
