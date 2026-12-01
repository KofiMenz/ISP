import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { PERMISSIONS } from "@mindeye/shared";
import { CustomersService } from "./customers.service";
import {
  CreateCustomerDto,
  ListCustomersQueryDto,
  UpdateCustomerDto,
} from "./dto/customer.dto";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

@ApiTags("customers")
@ApiBearerAuth()
@Controller("customers")
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  list(@Query() query: ListCustomersQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.list(query, actor);
  }

  @Get("export")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_EXPORT)
  @ApiOperation({ summary: "Export customers as CSV" })
  async export(
    @Query() query: ListCustomersQueryDto,
    @CurrentUser() actor: AuthPrincipal,
    @Res() res: Response,
  ) {
    const csv = await this.customers.exportCsv(query, actor);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="customers.csv"');
    res.send(csv);
  }

  @Post("import")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  @ApiOperation({ summary: "Bulk import customers (JSON array, max 5000)" })
  import(@Body() body: unknown, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.importCustomers(body, actor);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.getById(id, actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  create(@Body() dto: CreateCustomerDto, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.create(dto, actor);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  update(
    @Param("id") id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() actor: AuthPrincipal,
  ) {
    return this.customers.update(id, dto, actor);
  }

  @Post(":id/suspend")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_SUSPEND)
  suspend(@Param("id") id: string, @Body() body: { reason?: string }, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.setStatus(id, "SUSPENDED", actor, body?.reason);
  }

  @Post(":id/reactivate")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_SUSPEND)
  reactivate(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.setStatus(id, "ACTIVE", actor);
  }

  @Delete(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_DELETE)
  remove(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.customers.remove(id, actor);
  }
}
