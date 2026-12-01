import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Headers,
  RawBodyRequest,
  HttpCode,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { PaymentMethod, PaymentStatus } from "@mindeye/database";
import { PaymentsService } from "./payments.service";
import { BadRequestException } from "@nestjs/common";
import { Public, RequirePermissions } from "../common/decorators/auth.decorators";
import { PERMISSIONS } from "@mindeye/shared";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { IsEnum, IsNumber, IsObject, IsOptional, IsString } from "class-validator";
import type { Request } from "express";

class CreatePaymentDto {
  @IsString() customerId!: string;
  @IsEnum(PaymentMethod) method!: PaymentMethod;
  @IsNumber() amount!: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() invoiceId?: string;
  @IsOptional() @IsString() subscriptionId?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
  @IsOptional() confirm?: boolean;
}

class RefundDto {
  @IsOptional() @IsNumber() amount?: number;
  @IsOptional() @IsString() reason?: string;
}

@ApiTags("Payments")
@ApiBearerAuth()
@Controller("payments")
export class PaymentsController {
  private tid(u: AuthPrincipal): string {
    if (!u.tenantId) throw new BadRequestException("Tenant context required");
    return u.tenantId;
  }

  constructor(private readonly payments: PaymentsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.PAYMENTS_WRITE)
  @ApiOperation({ summary: "Record/initiate a payment (manual confirm or gateway checkout)" })
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreatePaymentDto) {
    return this.payments.create(this.tid(user), dto, user);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  list(
    @CurrentUser() user: AuthPrincipal,
    @Query("customerId") customerId?: string,
    @Query("status") status?: PaymentStatus,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.payments.list(this.tid(user), {
      customerId,
      status: status as PaymentStatus | undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.PAYMENTS_READ)
  findOne(@CurrentUser() user: AuthPrincipal, @Param("id") id: string) {
    return this.payments.findOne(this.tid(user), id);
  }

  @Post(":id/verify")
  @RequirePermissions(PERMISSIONS.PAYMENTS_WRITE)
  @ApiOperation({ summary: "Server-side verify + settle a pending gateway payment" })
  verify(@CurrentUser() user: AuthPrincipal, @Param("id") id: string) {
    return this.payments.verifyAndSettle(this.tid(user), id);
  }

  @Post(":id/refund")
  @RequirePermissions(PERMISSIONS.PAYMENTS_REFUND)
  refund(@CurrentUser() user: AuthPrincipal, @Param("id") id: string, @Body() dto: RefundDto) {
    return this.payments.refund(this.tid(user), id, dto, user);
  }

  /** Public webhook endpoint — signature-verified, idempotent. */
  @Public()
  @Post("webhook/:provider")
  @HttpCode(200)
  @ApiOperation({ summary: "Payment gateway webhook (public, signature-verified)" })
  webhook(
    @Param("provider") provider: string,
    @Headers("x-paystack-signature") paystackSig?: string,
    @Headers("x-hubtel-signature") hubtelSig?: string,
    @Req() req?: RawBodyRequest<Request>,
  ) {
    const raw = req?.rawBody ?? JSON.stringify(req?.body ?? {});
    const sig = provider.toUpperCase() === "PAYSTACK" ? paystackSig : hubtelSig;
    return this.payments.handleWebhook(provider.toUpperCase(), raw, sig);
  }
}
