import { Injectable } from "@nestjs/common";
import type { RouterAdapter, RouterConnectionInfo, RouterHealth, VendorCapabilities } from "./types";
import { MikrotikAdapter } from "./adapters/mikrotik.adapter";
import { UnifiAdapter } from "./adapters/unifi.adapter";
import { OmadaAdapter } from "./adapters/omada.adapter";
import type { RouterManufacturer } from "@mindeye/database";

/** Stub adapter for vendors whose cloud API needs per-tenant credentials —
 *  registered so capability flags and router records are honest. */
class UnimplementedAdapter implements RouterAdapter {
  constructor(
    readonly manufacturer: RouterManufacturer,
    readonly capabilities: VendorCapabilities,
  ) {}
  async testConnection(): Promise<RouterHealth> {
    return { reachable: false, error: "Adapter not implemented yet" };
  }
  async getHealth(): Promise<RouterHealth> {
    return { reachable: false, error: "Adapter not implemented yet" };
  }
}

@Injectable()
export class RouterAdapterFactory {
  private readonly adapters = new Map<RouterManufacturer, RouterAdapter>();

  constructor(
    private readonly mikrotik: MikrotikAdapter,
    private readonly unifi: UnifiAdapter,
    private readonly omada: OmadaAdapter,
  ) {
    this.adapters.set("MIKROTIK", mikrotik);
    this.adapters.set("UBNT_UNIFI", unifi);
    this.adapters.set("TP_LINK_OMADA", omada);
    this.adapters.set(
      "RUIJIE_REYEE",
      new UnimplementedAdapter("RUIJIE_REYEE", {
        supportsPPPoE: true, supportsHotspot: false, supportsVoucher: false,
        supportsRadius: false, supportsSessions: false, supportsBandwidth: false,
        supportsCaptivePortal: false, supportsFirmware: false,
        notes: "Reyee Reyee Cloud API requires per-tenant app credentials — adapter pending.",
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
    return this.adapters.get(manufacturer) ?? this.adapters.get("GENERIC")!;
  }

  /** Static capability matrix for all supported vendors. */
  capabilityMatrix(): { manufacturer: RouterManufacturer; capabilities: VendorCapabilities }[] {
    return [...this.adapters.entries()].map(([manufacturer, a]) => ({
      manufacturer,
      capabilities: a.capabilities,
    }));
  }
}
