import { Body, Controller, Get, Param, Post, Query, Res } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from "class-validator";
import type { Response } from "express";
import { PERMISSIONS } from "@mindeye/shared";
import { VouchersService, type GenerateVouchersInput } from "./vouchers.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

class GenerateVouchersDto implements GenerateVouchersInput {
  @ApiProperty({ example: 100, description: "Number of vouchers (1 = single)" })
  @IsInt()
  @Min(1)
  @Max(5000)
  @Type(() => Number)
  count!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  packageId?: string;

  @ApiPropertyOptional({ example: "March promo batch" })
  @IsOptional()
  @IsString()
  batchName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  price?: number;

  @ApiPropertyOptional({ default: "GHS" })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: "ISO date — unsold vouchers expire after this" })
  @IsOptional()
  @IsString()
  expiresAt?: string;

  @ApiPropertyOptional({ description: "Allocate batch to an agent — commission accrues per sale" })
  @IsOptional()
  @IsString()
  agentId?: string;
}

class ListVouchersQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  batchId?: string;
  @ApiPropertyOptional({ enum: ["UNSOLD", "SOLD", "ACTIVATED", "REDEEMED", "EXPIRED", "CANCELLED"] })
  @IsOptional()
  @IsIn(["UNSOLD", "SOLD", "ACTIVATED", "REDEEMED", "EXPIRED", "CANCELLED"])
  status?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
}

class MarkSoldDto {
  @ApiPropertyOptional({ description: "Customer purchasing the voucher" })
  @IsOptional()
  @IsString()
  customerId?: string;
}

class RedeemDto {
  @ApiProperty({ example: "K7P2-9QXM-TR4B" })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ description: "Customer redeeming the voucher" })
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  activateSubscription?: boolean;
}

@ApiTags("vouchers")
@ApiBearerAuth()
@Controller("vouchers")
export class VouchersController {
  constructor(private readonly vouchers: VouchersService) {}

  @Get("batches")
  @RequirePermissions(PERMISSIONS.VOUCHERS_READ)
  batches(@CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.listBatches(actor);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.VOUCHERS_READ)
  list(@Query() query: ListVouchersQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.listVouchers(query, actor);
  }

  @Get("export")
  @RequirePermissions(PERMISSIONS.VOUCHERS_READ)
  @ApiOperation({ summary: "Export voucher codes as CSV" })
  async export(@Query("batchId") batchId: string | undefined, @CurrentUser() actor: AuthPrincipal, @Res() res: Response) {
    const csv = await this.vouchers.exportCsv(batchId, actor);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="vouchers-${batchId ?? "all"}.csv"`);
    res.send(csv);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.VOUCHERS_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.getById(id, actor);
  }

  @Post("generate")
  @RequirePermissions(PERMISSIONS.VOUCHERS_WRITE)
  @ApiOperation({ summary: "Generate single or bulk vouchers (cryptographically random codes)" })
  generate(@Body() dto: GenerateVouchersDto, @CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.generate(dto, actor);
  }

  @Post(":id/mark-sold")
  @RequirePermissions(PERMISSIONS.VOUCHERS_WRITE)
  markSold(@Param("id") id: string, @Body() dto: MarkSoldDto, @CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.markSold(id, dto.customerId ?? null, actor);
  }

  @Post("redeem")
  @RequirePermissions(PERMISSIONS.VOUCHERS_WRITE)
  @ApiOperation({ summary: "Redeem a voucher code for a customer (activates subscription)" })
  redeem(@Body() dto: RedeemDto, @CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.redeem(dto.code, { customerId: dto.customerId, activateSubscription: dto.activateSubscription }, actor);
  }

  @Post(":id/cancel")
  @RequirePermissions(PERMISSIONS.VOUCHERS_WRITE)
  cancel(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.vouchers.cancel(id, actor);
  }
}
