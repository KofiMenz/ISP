import type { RouterManufacturer } from "@mindeye/database";

export interface RouterCredentials {
  username: string;
  password: string;
  apiSecret?: string;
}

export interface RouterConnectionInfo {
  id: string;
  host: string;
  apiPort: number;
  manufacturer: RouterManufacturer;
  credentials: RouterCredentials;
}

export interface RouterHealth {
  reachable: boolean;
  identity?: string;
  boardName?: string;
  version?: string;
  uptime?: string;
  cpuLoad?: number;
  freeMemory?: number;
  totalMemory?: number;
  latencyMs?: number;
  error?: string;
}

export interface LiveSession {
  id: string;
  username: string;
  ip?: string;
  mac?: string;
  uptime?: string;
  bytesIn?: number;
  bytesOut?: number;
  serviceType: "pppoe" | "hotspot" | "other";
}

export interface VendorCapabilities {
  supportsPPPoE: boolean;
  supportsHotspot: boolean;
  supportsVoucher: boolean;
  supportsRadius: boolean;
  supportsSessions: boolean;
  supportsBandwidth: boolean;
  supportsCaptivePortal: boolean;
  supportsFirmware: boolean;
  notes?: string;
}

/**
 * Common contract every vendor adapter implements.
 * Not all manufacturers support identical features — check capabilities
 * before calling optional methods.
 */
export interface RouterAdapter {
  readonly manufacturer: RouterManufacturer;
  readonly capabilities: VendorCapabilities;

  testConnection(conn: RouterConnectionInfo): Promise<RouterHealth>;
  getHealth(conn: RouterConnectionInfo): Promise<RouterHealth>;
  listSessions?(conn: RouterConnectionInfo, service?: "pppoe" | "hotspot"): Promise<LiveSession[]>;
  disconnectSession?(conn: RouterConnectionInfo, sessionId: string, service: "pppoe" | "hotspot"): Promise<void>;
  reboot?(conn: RouterConnectionInfo): Promise<void>;
}
