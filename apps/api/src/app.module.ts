import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { configuration, validateEnv } from "./config/configuration";
import { PrismaModule } from "./prisma/prisma.module";
import { CryptoModule } from "./common/crypto/crypto.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { PermissionsGuard } from "./common/guards/permissions.guard";
import { HealthModule } from "./health/health.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { TenantsModule } from "./tenants/tenants.module";
import { RolesModule } from "./roles/roles.module";
import { CustomersModule } from "./customers/customers.module";
import { PackagesModule } from "./packages/packages.module";
import { SubscriptionsModule } from "./subscriptions/subscriptions.module";
import { LocationsModule } from "./locations/locations.module";
import { VouchersModule } from "./vouchers/vouchers.module";
import { NetworkModule } from "./network/network.module";
import { RoutersModule } from "./routers/routers.module";
import { SessionsModule } from "./sessions/sessions.module";
import { RadiusModule } from "./radius/radius.module";
import { PaymentsModule } from "./payments/payments.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { PortalModule } from "./portal/portal.module";
import { AgentsModule } from "./agents/agents.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { MonitoringModule } from "./monitoring/monitoring.module";
import { SupportModule } from "./support/support.module";
import { SettingsModule } from "./settings/settings.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnv,
      envFilePath: [".env", "../../.env"],
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    CryptoModule,
    HealthModule,
    AuthModule,
    UsersModule,
    TenantsModule,
    RolesModule,
    CustomersModule,
    PackagesModule,
    SubscriptionsModule,
    LocationsModule,
    VouchersModule,
    NetworkModule,
    RoutersModule,
    SessionsModule,
    RadiusModule,
    PaymentsModule,
    InvoicesModule,
    PortalModule,
    AgentsModule,
    NotificationsModule,
    MonitoringModule,
    SupportModule,
    SettingsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
