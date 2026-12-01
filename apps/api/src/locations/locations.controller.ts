import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { PERMISSIONS } from "@mindeye/shared";
import { LocationsService } from "./locations.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

class LocationDto {
  @ApiPropertyOptional({ example: "East Legon" })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ enum: ["REGION", "CITY", "AREA", "BUILDING", "OTHER"], default: "AREA" })
  @IsOptional()
  @IsIn(["REGION", "CITY", "AREA", "BUILDING", "OTHER"])
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  parentId?: string;
}

@ApiTags("locations")
@ApiBearerAuth()
@Controller("locations")
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  list(@CurrentUser() actor: AuthPrincipal) {
    return this.locations.list(actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  create(@Body() dto: LocationDto, @CurrentUser() actor: AuthPrincipal) {
    return this.locations.create(dto, actor);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  update(@Param("id") id: string, @Body() dto: Partial<LocationDto>, @CurrentUser() actor: AuthPrincipal) {
    return this.locations.update(id, dto, actor);
  }

  @Delete(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  remove(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.locations.remove(id, actor);
  }
}
