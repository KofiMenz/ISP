import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@mindeye/shared";
import { TenantsService } from "./tenants.service";
import { CreateTenantDto, UpdateTenantDto } from "./dto/tenant.dto";
import { paginationQuerySchema } from "@mindeye/shared";
import { RequirePermissions } from "../common/decorators/auth.decorators";

@ApiTags("tenants")
@ApiBearerAuth()
@Controller("tenants")
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PLATFORM_TENANTS_READ)
  @ApiOperation({ summary: "List all ISP tenants (super admin)" })
  list(@Query() query: Record<string, unknown>) {
    const parsed = paginationQuerySchema.parse(query);
    const status = typeof query.status === "string" ? (query.status as never) : undefined;
    return this.tenants.list({ ...parsed, status });
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.PLATFORM_TENANTS_READ)
  get(@Param("id") id: string) {
    return this.tenants.getById(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PLATFORM_TENANTS_WRITE)
  @ApiOperation({ summary: "Register a new ISP tenant (optionally with owner account)" })
  create(@Body() dto: CreateTenantDto) {
    return this.tenants.create(dto);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.PLATFORM_TENANTS_WRITE)
  update(@Param("id") id: string, @Body() dto: UpdateTenantDto) {
    return this.tenants.update(id, dto);
  }

  @Post(":id/suspend")
  @RequirePermissions(PERMISSIONS.PLATFORM_TENANTS_WRITE)
  suspend(@Param("id") id: string) {
    return this.tenants.suspend(id);
  }
}
