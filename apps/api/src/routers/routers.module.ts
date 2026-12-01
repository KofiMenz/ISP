import { Module } from "@nestjs/common";
import { RoutersController } from "./routers.controller";
import { RoutersService } from "./routers.service";
import { NetworkModule } from "../network/network.module";

@Module({
  imports: [NetworkModule],
  controllers: [RoutersController],
  providers: [RoutersService],
  exports: [RoutersService],
})
export class RoutersModule {}
