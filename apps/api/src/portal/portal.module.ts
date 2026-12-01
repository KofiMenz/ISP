import { Module } from "@nestjs/common";
import { PortalController } from "./portal.controller";
import { PortalService } from "./portal.service";
import { PrismaModule } from "../prisma/prisma.module";
import { VouchersModule } from "../vouchers/vouchers.module";
import { PaymentsModule } from "../payments/payments.module";

@Module({
  imports: [PrismaModule, VouchersModule, PaymentsModule],
  controllers: [PortalController],
  providers: [PortalService],
})
export class PortalModule {}
