import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIP, IsNotEmpty, IsOptional, IsString, IsUUID } from "class-validator";
import { PERMISSIONS } from "@mindeye/shared";
import { RadiusService, type CreateNasInput } from "./radius.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

class CreateNasDto implements CreateNasInput {
  @ApiProperty({ example: "Main Hotspot Router" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: "192.168.88.1" })
  @IsString()
  @IsNotEmpty()
  nasIpAddress!: string;

  @ApiProperty({ description: "RADIUS shared secret — stored encrypted" })
  @IsString()
  @IsNotEmpty()
  secret!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  routerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shortname?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;
}

class UpdateNasDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shortname?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  routerId?: string;

  @ApiPropertyOptional({ description: "Rotate shared secret" })
  @IsOptional()
  @IsString()
  secret?: string;
}

@ApiTags("radius")
@ApiBearerAuth()
@Controller("radius")
export class RadiusController {
  constructor(private readonly radius: RadiusService) {}

  @Get("nas")
  @RequirePermissions(PERMISSIONS.RADIUS_READ)
  listNas(@CurrentUser() actor: AuthPrincipal) {
    return this.radius.listNas(actor);
  }

  @Post("nas")
  @RequirePermissions(PERMISSIONS.RADIUS_WRITE)
  createNas(@Body() dto: CreateNasDto, @CurrentUser() actor: AuthPrincipal) {
    return this.radius.createNas(dto, actor);
  }

  @Patch("nas/:id")
  @RequirePermissions(PERMISSIONS.RADIUS_WRITE)
  updateNas(@Param("id") id: string, @Body() dto: UpdateNasDto, @CurrentUser() actor: AuthPrincipal) {
    return this.radius.updateNas(id, dto, actor);
  }

  @Delete("nas/:id")
  @RequirePermissions(PERMISSIONS.RADIUS_WRITE)
  removeNas(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.radius.removeNas(id, actor);
  }

  @Post("reconcile")
  @RequirePermissions(PERMISSIONS.RADIUS_WRITE)
  @ApiOperation({ summary: "Reconcile radacct rows into sessions/accounting (idempotent)" })
  reconcile() {
    return this.radius.reconcileAccounting();
  }
}
