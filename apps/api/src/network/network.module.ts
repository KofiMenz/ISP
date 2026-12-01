import { Module } from "@nestjs/common";
import { MikrotikAdapter } from "./adapters/mikrotik.adapter";
import { UnifiAdapter } from "./adapters/unifi.adapter";
import { OmadaAdapter } from "./adapters/omada.adapter";
import { RouterAdapterFactory } from "./router-adapter.factory";

@Module({
  providers: [MikrotikAdapter, UnifiAdapter, OmadaAdapter, RouterAdapterFactory],
  exports: [RouterAdapterFactory],
})
export class NetworkModule {}
