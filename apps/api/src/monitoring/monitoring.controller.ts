import { Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { MonitoringService } from "./monitoring.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { PERMISSIONS } from "@mindeye/shared";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { BadRequestException } from "@nestjs/common";

@ApiTags("Monitoring & Reports")
@ApiBearerAuth()
@Controller()
export class MonitoringController {
  constructor(private readonly monitoring: MonitoringService) {}

  private tid(u: AuthPrincipal): string {
    if (!u.tenantId) throw new BadRequestException("Tenant context required");
    return u.tenantId;
  }

  @Get("dashboard/stats")
  @RequirePermissions(PERMISSIONS.NETWORK_MONITOR_READ)
  @ApiOperation({ summary: "Executive dashboard — real DB aggregates" })
  dashboard(@CurrentUser() u: AuthPrincipal) {
    return this.monitoring.dashboard(this.tid(u));
  }

  @Get("reports/revenue")
  @RequirePermissions(PERMISSIONS.REPORTS_FINANCIAL_READ)
  revenue(@CurrentUser() u: AuthPrincipal, @Query("days") days?: string) {
    return this.monitoring.revenueReport(this.tid(u), days ? Number(days) : 30);
  }

  @Get("reports/customers")
  @RequirePermissions(PERMISSIONS.REPORTS_FINANCIAL_READ)
  customers(@CurrentUser() u: AuthPrincipal, @Query("months") months?: string) {
    return this.monitoring.customerGrowthReport(this.tid(u), months ? Number(months) : 12);
  }

  @Get("reports/vouchers")
  @RequirePermissions(PERMISSIONS.REPORTS_FINANCIAL_READ)
  vouchers(@CurrentUser() u: AuthPrincipal, @Query("days") days?: string) {
    return this.monitoring.voucherReport(this.tid(u), days ? Number(days) : 30);
  }

  @Get("reports/outstanding")
  @RequirePermissions(PERMISSIONS.REPORTS_FINANCIAL_READ)
  outstanding(@CurrentUser() u: AuthPrincipal) {
    return this.monitoring.outstandingReport(this.tid(u));
  }

  @Get("monitoring/events")
  @RequirePermissions(PERMISSIONS.NETWORK_MONITOR_READ)
  events(@CurrentUser() u: AuthPrincipal, @Query("severity") severity?: string, @Query("unacked") unacked?: string, @Query("page") page?: string) {
    return this.monitoring.events(this.tid(u), {
      severity, unacked: unacked === "true", page: page ? Number(page) : undefined,
    });
  }

  @Post("monitoring/events/:id/acknowledge")
  @RequirePermissions(PERMISSIONS.NETWORK_MONITOR_READ)
  acknowledge(@CurrentUser() u: AuthPrincipal, @Param("id") id: string) {
    return this.monitoring.acknowledgeEvent(this.tid(u), id, u.userId);
  }

  @Post("monitoring/health-sweep")
  @RequirePermissions(PERMISSIONS.NETWORK_MONITOR_READ)
  @ApiOperation({ summary: "Manually trigger router health sweep" })
  sweep() {
    return this.monitoring.healthSweep();
  }
}
