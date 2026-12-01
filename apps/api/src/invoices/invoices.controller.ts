import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { InvoiceStatus } from "@mindeye/database";
import { InvoicesService } from "./invoices.service";
import { InvoicesPdfService } from "./pdf.service";
import { BadRequestException } from "@nestjs/common";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { PERMISSIONS } from "@mindeye/shared";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { IsArray, IsDateString, IsNumber, IsOptional, IsString, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

class InvoiceItemDto {
  @IsString() description!: string;
  @IsOptional() @IsNumber() quantity?: number;
  @IsNumber() unitPrice!: number;
  @IsOptional() @IsNumber() total?: number;
}

class CreateInvoiceDto {
  @IsString() customerId!: string;
  @IsOptional() @IsString() subscriptionId?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => InvoiceItemDto)
  items!: InvoiceItemDto[];
}

@ApiTags("Invoices")
@ApiBearerAuth()
@Controller("invoices")
export class InvoicesController {
  private tid(u: AuthPrincipal): string {
    if (!u.tenantId) throw new BadRequestException("Tenant context required");
    return u.tenantId;
  }

  constructor(
    private readonly invoices: InvoicesService,
    private readonly pdf: InvoicesPdfService,
  ) {}

  @Post()
  @RequirePermissions(PERMISSIONS.INVOICES_WRITE)
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateInvoiceDto) {
    return this.invoices.create(this.tid(user), {
      ...dto,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
    });
  }

  @Get()
  @RequirePermissions(PERMISSIONS.INVOICES_READ)
  list(
    @CurrentUser() user: AuthPrincipal,
    @Query("status") status?: InvoiceStatus,
    @Query("customerId") customerId?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.invoices.list(this.tid(user), {
      status: status as InvoiceStatus | undefined,
      customerId,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.INVOICES_READ)
  findOne(@CurrentUser() user: AuthPrincipal, @Param("id") id: string) {
    return this.invoices.findOne(this.tid(user), id);
  }

  @Get(":id/pdf")
  @RequirePermissions(PERMISSIONS.INVOICES_READ)
  @ApiOperation({ summary: "Download invoice as PDF" })
  async download(@CurrentUser() user: AuthPrincipal, @Param("id") id: string, @Res() res: Response) {
    const buffer = await this.pdf.invoicePdf(this.tid(user), id);
    const invoice = await this.invoices.findOne(this.tid(user), id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="invoice-${invoice.invoiceNumber}.pdf"`);
    res.send(buffer);
  }

  @Post(":id/issue")
  @RequirePermissions(PERMISSIONS.INVOICES_WRITE)
  @ApiOperation({ summary: "Issue a draft invoice (DRAFT → SENT)" })
  issue(@CurrentUser() user: AuthPrincipal, @Param("id") id: string) {
    return this.invoices.issue(this.tid(user), id);
  }

  @Post(":id/void")
  @RequirePermissions(PERMISSIONS.INVOICES_WRITE)
  void(@CurrentUser() user: AuthPrincipal, @Param("id") id: string) {
    return this.invoices.void(this.tid(user), id);
  }
}
