import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString } from "class-validator";
import { PERMISSIONS } from "@mindeye/shared";
import { RoutersService } from "./routers.service";
import { CreateRouterDto, ListRoutersQueryDto, UpdateRouterDto } from "./dto/router.dto";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

class SessionsQueryDto {
  @ApiPropertyOptional({ enum: ["pppoe", "hotspot"], default: "pppoe" })
  @IsOptional()
  @IsIn(["pppoe", "hotspot"])
  service?: "pppoe" | "hotspot";
}

class DisconnectDto {
  @ApiProperty()
  @IsString()
  sessionId!: string;

  @ApiPropertyOptional({ enum: ["pppoe", "hotspot"], default: "pppoe" })
  @IsIn(["pppoe", "hotspot"])
  service?: "pppoe" | "hotspot";
}

@ApiTags("routers")
@ApiBearerAuth()
@Controller("routers")
export class RoutersController {
  constructor(private readonly routers: RoutersService) {}

  @Get("capabilities")
  @RequirePermissions(PERMISSIONS.ROUTERS_READ)
  @ApiOperation({ summary: "Vendor capability matrix — supported/partial/unavailable features" })
  capabilities() {
    return this.routers.capabilityMatrix();
  }

  @Get()
  @RequirePermissions(PERMISSIONS.ROUTERS_READ)
  list(@Query() query: ListRoutersQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.list(query, actor);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.ROUTERS_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.getById(id, actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ROUTERS_WRITE)
  create(@Body() dto: CreateRouterDto, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.create(dto, actor);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.ROUTERS_WRITE)
  update(@Param("id") id: string, @Body() dto: UpdateRouterDto, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.update(id, dto, actor);
  }

  @Delete(":id")
  @RequirePermissions(PERMISSIONS.ROUTERS_WRITE)
  remove(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.remove(id, actor);
  }

  @Post(":id/check")
  @RequirePermissions(PERMISSIONS.ROUTERS_READ)
  @ApiOperation({ summary: "Live health check via vendor adapter" })
  check(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.check(id, actor);
  }

  @Get(":id/sessions")
  @RequirePermissions(PERMISSIONS.SESSIONS_READ)
  @ApiOperation({ summary: "Live sessions from the router (vendor permitting)" })
  sessions(@Param("id") id: string, @Query() query: SessionsQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.liveSessions(id, query.service ?? "pppoe", actor);
  }

  @Post(":id/disconnect")
  @RequirePermissions(PERMISSIONS.SESSIONS_WRITE)
  @ApiOperation({ summary: "Disconnect a live session on the router" })
  disconnect(@Param("id") id: string, @Body() dto: DisconnectDto, @CurrentUser() actor: AuthPrincipal) {
    return this.routers.disconnectSession(id, dto.service ?? "pppoe", dto.sessionId, actor);
  }
}
