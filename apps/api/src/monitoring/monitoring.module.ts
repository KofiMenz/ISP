import { Module } from "@nestjs/common";
import { MonitoringController } from "./monitoring.controller";
import { MonitoringService } from "./monitoring.service";
import { PrismaModule } from "../prisma/prisma.module";
import { RoutersModule } from "../routers/routers.module";

@Module({
  imports: [PrismaModule, RoutersModule],
  controllers: [MonitoringController],
  providers: [MonitoringService],
})
export class MonitoringModule {}
