import { Module } from "@nestjs/common";
import { MikrotikAdapter } from "./adapters/mikrotik.adapter";
import { RouterAdapterFactory } from "./router-adapter.factory";

@Module({
  providers: [MikrotikAdapter, RouterAdapterFactory],
  exports: [MikrotikAdapter, RouterAdapterFactory],
})
export class NetworkModule {}
