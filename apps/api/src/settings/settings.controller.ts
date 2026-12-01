import { Body, Controller, Get, Patch } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@mindeye/shared";
import { SettingsService } from "./settings.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

@ApiTags("settings")
@ApiBearerAuth()
@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.TENANT_SETTINGS_READ)
  @ApiOperation({ summary: "Get current tenant business settings" })
  get(@CurrentUser() actor: AuthPrincipal) {
    return this.settings.get(actor);
  }

  @Patch()
  @RequirePermissions(PERMISSIONS.TENANT_SETTINGS_WRITE)
  @ApiOperation({ summary: "Update tenant business settings" })
  update(@Body() dto: Record<string, unknown>, @CurrentUser() actor: AuthPrincipal) {
    return this.settings.update(dto, actor);
  }
}
