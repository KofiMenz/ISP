import { Injectable, Logger } from "@nestjs/common";
import type {
  LiveSession,
  RouterAdapter,
  RouterConnectionInfo,
  RouterHealth,
  VendorCapabilities,
} from "../types";

interface UnifiLoginResponse {
  meta?: { rc?: string; msg?: string };
  data?: Array<{ name?: string; ip?: string }>;
  token?: string;
}

/**
 * Ubiquiti UniFi Network Application adapter.
 * Classic controller API: POST {base}/api/login → token cookie →
 * GET {base}/proxy/network/api/s/{site}/stat/...
 *
 * Requires: controller reachable over HTTPS (self-signed certs are common —
 * NODE_TLS_REJECT_UNAUTHORIZED may need relaxing ONLY for the controller host
 * in lab deployments; production should use a proper cert).
 */
@Injectable()
export class UnifiAdapter implements RouterAdapter {
  readonly manufacturer = "UBNT_UNIFI" as const;
  private readonly logger = new Logger(UnifiAdapter.name);

  readonly capabilities: VendorCapabilities = {
    supportsPPPoE: false, // UniFi gateways terminate PPPoE; sessions are client+guest
    supportsHotspot: true, // guest/hotspot authorizations
    supportsVoucher: false, // via external voucher systems, not native API
    supportsRadius: true,
    supportsSessions: true,
    supportsBandwidth: true,
    supportsCaptivePortal: true,
    supportsFirmware: true,
    notes: "UniFi controller API — device/session stats; PPPoE termination is on the gateway, not exposed per-subscriber here.",
  };

  private baseUrl(conn: RouterConnectionInfo): string {
    return `https://${conn.host}:${conn.apiPort || 443}`;
  }

  private async login(conn: RouterConnectionInfo): Promise<string> {
    const res = await fetch(`${this.baseUrl(conn)}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: conn.credentials.username,
        password: conn.credentials.password,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`UniFi login failed: HTTP ${res.status}`);
    const body = (await res.json()) as UnifiLoginResponse;
    if (body.meta?.rc !== "ok" && !body.token) {
      throw new Error(body.meta?.msg ?? "UniFi login rejected");
    }
    const cookie = res.headers.get("set-cookie") ?? "";
    const tokenMatch = cookie.match(/TOKEN=([^;]+)/);
    return tokenMatch?.[1] ?? body.token ?? "";
  }

  private async apiGet<T>(conn: RouterConnectionInfo, token: string, path: string): Promise<T> {
    const res = await fetch(`${this.baseUrl(conn)}/proxy/network${path}`, {
      headers: {
        Cookie: `TOKEN=${token}`,
        ...(conn.credentials.apiSecret ? { "X-API-KEY": conn.credentials.apiSecret } : {}),
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`UniFi API ${path}: HTTP ${res.status}`);
    return res.json() as Promise<T>;
  }

  async testConnection(conn: RouterConnectionInfo): Promise<RouterHealth> {
    return this.getHealth(conn);
  }

  async getHealth(conn: RouterConnectionInfo): Promise<RouterHealth> {
    const started = Date.now();
    try {
      const token = await this.login(conn);
      const sites = await this.apiGet<{ data?: Array<{ name?: string; desc?: string }> }>(
        conn, token, "/api/self/sites",
      );
      const site = sites.data?.[0]?.name ?? "default";
      const stat = await this.apiGet<{ data?: Array<Record<string, unknown>> }>(
        conn, token, `/api/s/${site}/stat/device`,
      ).catch(() => ({ data: [] }));
      const devices = stat.data ?? [];
      const gateway = devices.find((d) => String(d.type) === "ugw" || String(d.type) === "uxg") ?? devices[0];
      return {
        reachable: true,
        identity: gateway ? String(gateway.name ?? gateway.model ?? "UniFi") : "UniFi controller",
        boardName: gateway ? String(gateway.model ?? "") : undefined,
        version: gateway?.version ? String(gateway.version) : undefined,
        uptime: gateway?.uptime ? String(gateway.uptime) : undefined,
        cpuLoad: gateway?.systemStats
          ? Number((gateway.systemStats as Record<string, unknown>).cpu ?? NaN) || undefined
          : undefined,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      this.logger.warn(`UniFi ${conn.host} unreachable: ${err instanceof Error ? err.message : err}`);
      return {
        reachable: false,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async listSessions(conn: RouterConnectionInfo): Promise<LiveSession[]> {
    const token = await this.login(conn);
    const sites = await this.apiGet<{ data?: Array<{ name?: string }> }>(
      conn, token, "/api/self/sites",
    );
    const site = sites.data?.[0]?.name ?? "default";
    const res = await this.apiGet<{ data?: Array<Record<string, unknown>> }>(
      conn, token, `/api/s/${site}/stat/session`,
    );
    return (res.data ?? []).map((s) => ({
      id: String(s._id ?? s.mac ?? ""),
      username: String(s.hostname ?? s.mac ?? "unknown"),
      ip: s.ip ? String(s.ip) : undefined,
      mac: s.mac ? String(s.mac) : undefined,
      uptime: s.uptime ? String(s.uptime) : undefined,
      bytesIn: Number(s.rx_bytes ?? 0),
      bytesOut: Number(s.tx_bytes ?? 0),
      serviceType: "hotspot" as const,
    }));
  }
}
