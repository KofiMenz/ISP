import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@mindeye/shared";
import { PackagesService } from "./packages.service";
import { CreatePackageDto, ListPackagesQueryDto, UpdatePackageDto } from "./dto/package.dto";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

@ApiTags("packages")
@ApiBearerAuth()
@Controller("packages")
export class PackagesController {
  constructor(private readonly packages: PackagesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PACKAGES_READ)
  list(@Query() query: ListPackagesQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.packages.list(query, actor);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.PACKAGES_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.packages.getById(id, actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PACKAGES_WRITE)
  create(@Body() dto: CreatePackageDto, @CurrentUser() actor: AuthPrincipal) {
    return this.packages.create(dto, actor);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.PACKAGES_WRITE)
  update(@Param("id") id: string, @Body() dto: UpdatePackageDto, @CurrentUser() actor: AuthPrincipal) {
    return this.packages.update(id, dto, actor);
  }

  @Post(":id/deactivate")
  @RequirePermissions(PERMISSIONS.PACKAGES_WRITE)
  @ApiOperation({ summary: "Deactivate a package (kept for historical records)" })
  deactivate(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.packages.deactivate(id, actor);
  }
}
