import { Module } from "@nestjs/common";
import { PaymentsController } from "./payments.controller";
import { PaymentsService } from "./payments.service";
import { PaystackProvider } from "./providers/paystack.provider";
import { HubtelProvider } from "./providers/hubtel.provider";
import { PrismaModule } from "../prisma/prisma.module";
import { VouchersModule } from "../vouchers/vouchers.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";

@Module({
  imports: [PrismaModule, VouchersModule, SubscriptionsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaystackProvider, HubtelProvider],
  exports: [PaymentsService],
})
export class PaymentsModule {}
