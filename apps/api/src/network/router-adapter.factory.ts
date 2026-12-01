import { Injectable } from "@nestjs/common";
import type { RouterAdapter, RouterConnectionInfo, RouterHealth, LiveSession, VendorCapabilities } from "./types";
import { MikrotikAdapter } from "./adapters/mikrotik.adapter";
import type { RouterManufacturer } from "@mindeye/database";

/** Stub adapters for vendors landing in Phase 7 — defined here so the
 *  capability matrix and router records can be created now. */
class UnimplementedAdapter implements RouterAdapter {
  constructor(
    readonly manufacturer: RouterManufacturer,
    readonly capabilities: VendorCapabilities,
  ) {}
  async testConnection(): Promise<RouterHealth> {
    return { reachable: false, error: "Adapter not implemented yet (Phase 7)" };
  }
  async getHealth(): Promise<RouterHealth> {
    return { reachable: false, error: "Adapter not implemented yet (Phase 7)" };
  }
}

@Injectable()
export class RouterAdapterFactory {
  private readonly adapters = new Map<RouterManufacturer, RouterAdapter>();

  constructor(private readonly mikrotik: MikrotikAdapter) {
    this.adapters.set("MIKROTIK", mikrotik);
    this.adapters.set(
      "UBNT_UNIFI",
      new UnimplementedAdapter("UBNT_UNIFI", {
        supportsPPPoE: true, supportsHotspot: false, supportsVoucher: false,
        supportsRadius: true, supportsSessions: true, supportsBandwidth: true,
        supportsCaptivePortal: true, supportsFirmware: true,
        notes: "UniFi controller API — Phase 7",
      }),
    );
    this.adapters.set(
      "TP_LINK_OMADA",
      new UnimplementedAdapter("TP_LINK_OMADA", {
        supportsPPPoE: true, supportsHotspot: true, supportsVoucher: false,
        supportsRadius: false, supportsSessions: true, supportsBandwidth: true,
        supportsCaptivePortal: true, supportsFirmware: true,
        notes: "Omada controller API — Phase 7",
      }),
    );
    this.adapters.set(
      "RUIJIE_REYEE",
      new UnimplementedAdapter("RUIJIE_REYEE", {
        supportsPPPoE: true, supportsHotspot: false, supportsVoucher: false,
        supportsRadius: false, supportsSessions: false, supportsBandwidth: false,
        supportsCaptivePortal: false, supportsFirmware: false,
        notes: "Reyee cloud API — Phase 7, limited capability set",
      }),
    );
    this.adapters.set(
      "GENERIC",
      new UnimplementedAdapter("GENERIC", {
        supportsPPPoE: false, supportsHotspot: false, supportsVoucher: false,
        supportsRadius: false, supportsSessions: false, supportsBandwidth: false,
        supportsCaptivePortal: false, supportsFirmware: false,
        notes: "Inventory/monitoring only — SNMP health checks in Phase 12",
      }),
    );
  }

  get(manufacturer: RouterManufacturer): RouterAdapter {
    const adapter = this.adapters.get(manufacturer) ?? this.adapters.get("GENERIC")!;
    return adapter;
  }

  /** Static capability matrix for all supported vendors. */
  capabilityMatrix(): { manufacturer: RouterManufacturer; capabilities: VendorCapabilities }[] {
    return [...this.adapters.entries()].map(([manufacturer, a]) => ({
      manufacturer,
      capabilities: a.capabilities,
    }));
  }
}
