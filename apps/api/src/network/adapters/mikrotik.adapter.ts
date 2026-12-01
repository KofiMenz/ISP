import { Injectable, Logger } from "@nestjs/common";
import { RouterOSAPI } from "node-routeros";
import type {
  LiveSession,
  RouterAdapter,
  RouterConnectionInfo,
  RouterHealth,
  VendorCapabilities,
} from "../types";

/**
 * MikroTik RouterOS API adapter (port 8728 plain / 8729 TLS).
 * Uses the `routeros-client` package implementing the RouterOS API protocol.
 */
@Injectable()
export class MikrotikAdapter implements RouterAdapter {
  readonly manufacturer = "MIKROTIK" as const;
  private readonly logger = new Logger(MikrotikAdapter.name);

  readonly capabilities: VendorCapabilities = {
    supportsPPPoE: true,
    supportsHotspot: true,
    supportsVoucher: true,
    supportsRadius: true,
    supportsSessions: true,
    supportsBandwidth: true,
    supportsCaptivePortal: true,
    supportsFirmware: true,
    notes: "Full feature support via RouterOS API. RADIUS recommended for hotspot/PPPoE at scale.",
  };

  private async withApi<T>(conn: RouterConnectionInfo, fn: (api: RouterOSAPI) => Promise<T>): Promise<T> {
    const api = new RouterOSAPI({
      host: conn.host,
      user: conn.credentials.username,
      password: conn.credentials.password,
      port: conn.apiPort || 8728,
      timeout: 10,
    });
    await api.connect();
    try {
      return await fn(api);
    } finally {
      try {
        await api.close();
      } catch {
        /* ignore close errors */
      }
    }
  }

  async testConnection(conn: RouterConnectionInfo): Promise<RouterHealth> {
    return this.getHealth(conn);
  }

  async getHealth(conn: RouterConnectionInfo): Promise<RouterHealth> {
    const started = Date.now();
    try {
      return await this.withApi(conn, async (api) => {
        const [identityRes, resourceRes] = (await Promise.all([
          api.write("/system/identity/print").catch(() => []),
          api.write("/system/resource/print").catch(() => []),
        ])) as Record<string, string>[][];
        const identity = identityRes?.[0]?.name;
        const r: Record<string, string> = resourceRes?.[0] ?? {};
        return {
          reachable: true,
          identity,
          boardName: r["board-name"],
          version: r.version,
          uptime: r.uptime,
          cpuLoad: r["cpu-load"] != null ? Number(r["cpu-load"]) : undefined,
          freeMemory: r["free-memory"] != null ? Number(r["free-memory"]) : undefined,
          totalMemory: r["total-memory"] != null ? Number(r["total-memory"]) : undefined,
          latencyMs: Date.now() - started,
        };
      });
    } catch (err) {
      this.logger.warn(`MikroTik ${conn.host} unreachable: ${err instanceof Error ? err.message : err}`);
      return {
        reachable: false,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async listSessions(
    conn: RouterConnectionInfo,
    service: "pppoe" | "hotspot" = "pppoe",
  ): Promise<LiveSession[]> {
    return this.withApi(conn, async (api) => {
      const path = service === "pppoe" ? "/ppp/active/print" : "/ip/hotspot/active/print";
      const rows = await api.write(path).catch(() => []);
      return (Array.isArray(rows) ? rows : [rows]).map((row: Record<string, string>) => ({
        id: row[".id"] ?? row.name ?? "",
        username: service === "pppoe" ? row.name ?? "" : row.user ?? "",
        ip: service === "pppoe" ? row.address : row.address,
        mac: row["mac-address"],
        uptime: row.uptime,
        bytesIn: Number(row["bytes-in"] ?? 0),
        bytesOut: Number(row["bytes-out"] ?? 0),
        serviceType: service,
      }));
    });
  }

  async disconnectSession(
    conn: RouterConnectionInfo,
    sessionId: string,
    service: "pppoe" | "hotspot",
  ): Promise<void> {
    const path = service === "pppoe" ? "/ppp/active/remove" : "/ip/hotspot/active/remove";
    await this.withApi(conn, (api) => api.write(path, [".id=" + sessionId]));
  }

  async reboot(conn: RouterConnectionInfo): Promise<void> {
    await this.withApi(conn, (api) => api.write("/system/reboot"));
  }

}
