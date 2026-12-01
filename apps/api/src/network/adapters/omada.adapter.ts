import { Injectable, Logger } from "@nestjs/common";
import type {
  LiveSession,
  RouterAdapter,
  RouterConnectionInfo,
  RouterHealth,
  VendorCapabilities,
} from "../types";

interface OmadaTokenResponse {
  errorCode?: number;
  msg?: string;
  result?: { token?: string };
}

/**
 * TP-Link Omada controller adapter (Open API, v5).
 * Flow: POST /openapi/authorize/token (client_id + client_secret) → bearer
 * token → GET /openapi/v1/{omadacId}/devices etc.
 *
 * NOTE: Omada Open API credentials (client_id/client_secret) are issued per
 * controller in the Omada UI — store client_id in apiUsername-equivalent
 * field usage below: username=client_id, password=client_secret, apiSecret=
 * omadacId when the controller is multi-site.
 */
@Injectable()
export class OmadaAdapter implements RouterAdapter {
  readonly manufacturer = "TP_LINK_OMADA" as const;
  private readonly logger = new Logger(OmadaAdapter.name);

  readonly capabilities: VendorCapabilities = {
    supportsPPPoE: true, // via gateway PPPoE server (limited visibility)
    supportsHotspot: true, // Omada portal/guest
    supportsVoucher: false,
    supportsRadius: false, // Omada uses its own portal auth
    supportsSessions: true,
    supportsBandwidth: true,
    supportsCaptivePortal: true,
    supportsFirmware: true,
    notes: "Omada Open API v5 — token-based; per-site omadacId may be required.",
  };

  private base(conn: RouterConnectionInfo): string {
    return `https://${conn.host}:${conn.apiPort || 8043}`;
  }

  private async getToken(conn: RouterConnectionInfo): Promise<string> {
    const res = await fetch(`${this.base(conn)}/openapi/authorize/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        omadaControllerId: conn.credentials.apiSecret ?? "",
        client_id: conn.credentials.username,
        client_secret: conn.credentials.password,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json()) as OmadaTokenResponse;
    if (body.errorCode !== 0 || !body.result?.token) {
      throw new Error(body.msg ?? `Omada token failed (errorCode ${body.errorCode})`);
    }
    return body.result.token;
  }

  private async apiGet<T>(conn: RouterConnectionInfo, token: string, path: string): Promise<T> {
    const res = await fetch(`${this.base(conn)}/openapi/v1${path}`, {
      headers: { Authorization: `AccessToken=${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json()) as { errorCode?: number; msg?: string; result?: T };
    if (body.errorCode !== 0) throw new Error(body.msg ?? `Omada API error ${body.errorCode}`);
    return body.result as T;
  }

  async testConnection(conn: RouterConnectionInfo): Promise<RouterHealth> {
    return this.getHealth(conn);
  }

  async getHealth(conn: RouterConnectionInfo): Promise<RouterHealth> {
    const started = Date.now();
    try {
      const token = await this.getToken(conn);
      const devices = await this.apiGet<Array<Record<string, unknown>>>(
        conn, token, `/sites/Default/devices`,
      ).catch(() => [] as Array<Record<string, unknown>>);
      const gw = devices[0];
      return {
        reachable: true,
        identity: "Omada Controller",
        boardName: gw ? String(gw.model ?? "") : undefined,
        uptime: gw?.uptime ? String(gw.uptime) : undefined,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      this.logger.warn(`Omada ${conn.host} unreachable: ${err instanceof Error ? err.message : err}`);
      return {
        reachable: false,
        latencyMs: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async listSessions(conn: RouterConnectionInfo): Promise<LiveSession[]> {
    const token = await this.getToken(conn);
    const clients = await this.apiGet<Array<Record<string, unknown>>>(
      conn, token, `/sites/Default/clients`,
    ).catch(() => [] as Array<Record<string, unknown>>);
    return clients.map((c) => ({
      id: String(c.mac ?? c.id ?? ""),
      username: String(c.name ?? c.mac ?? "unknown"),
      ip: c.ip ? String(c.ip) : undefined,
      mac: c.mac ? String(c.mac) : undefined,
      bytesIn: Number(c.rxBytes ?? c.upstreamRealTimeSpeed ?? 0),
      bytesOut: Number(c.txBytes ?? c.downstreamRealTimeSpeed ?? 0),
      serviceType: "hotspot" as const,
    }));
  }
}
