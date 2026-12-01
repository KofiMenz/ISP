import { Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { NotificationChannel, NotificationStatus } from "@mindeye/database";
import { NotificationsService } from "./notifications.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { PERMISSIONS } from "@mindeye/shared";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { BadRequestException } from "@nestjs/common";

@ApiTags("Notifications")
@ApiBearerAuth()
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  private tid(u: AuthPrincipal): string {
    if (!u.tenantId) throw new BadRequestException("Tenant context required");
    return u.tenantId;
  }

  @Get()
  @RequirePermissions(PERMISSIONS.TENANT_SETTINGS_READ)
  list(@CurrentUser() u: AuthPrincipal, @Query("status") status?: NotificationStatus, @Query("channel") channel?: NotificationChannel, @Query("page") page?: string) {
    return this.notifications.list(this.tid(u), {
      status, channel, page: page ? Number(page) : undefined,
    });
  }

  @Get("templates")
  @RequirePermissions(PERMISSIONS.TENANT_SETTINGS_READ)
  @ApiOperation({ summary: "List built-in message templates" })
  templates() {
    return this.notifications.templates();
  }

  @Post(":id/retry")
  @RequirePermissions(PERMISSIONS.TENANT_SETTINGS_WRITE)
  retry(@CurrentUser() u: AuthPrincipal, @Param("id") id: string) {
    return this.notifications.retry(this.tid(u), id);
  }
}
