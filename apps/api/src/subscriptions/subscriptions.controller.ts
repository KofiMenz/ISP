import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";
import { Type } from "class-transformer";
import { PERMISSIONS } from "@mindeye/shared";
import type { SubscriptionStatus } from "@mindeye/database";
import { SubscriptionsService, type CreateSubscriptionInput } from "./subscriptions.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

class CreateSubscriptionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  customerId!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  packageId!: string;

  @ApiPropertyOptional({ description: "Staff manual activation (normally post-payment)" })
  @IsOptional()
  @IsBoolean()
  activateNow?: boolean;
}

class ListSubscriptionsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
  @ApiPropertyOptional({ enum: ["PENDING", "ACTIVE", "EXPIRED", "SUSPENDED", "CANCELLED"] })
  @IsOptional()
  @IsIn(["PENDING", "ACTIVE", "EXPIRED", "SUSPENDED", "CANCELLED"])
  status?: SubscriptionStatus;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerId?: string;
}

@ApiTags("subscriptions")
@ApiBearerAuth()
@Controller("subscriptions")
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_READ)
  list(@Query() query: ListSubscriptionsQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.list(query, actor);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.getById(id, actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE)
  @ApiOperation({ summary: "Create a subscription (PENDING until payment/voucher/manual activation)" })
  create(@Body() dto: CreateSubscriptionDto, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.create(
      { ...dto, source: "MANUAL" } satisfies CreateSubscriptionInput,
      actor,
    );
  }

  @Post(":id/activate")
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE)
  @ApiOperation({ summary: "Activate subscription (computes expiry from package)" })
  activate(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.activate(id, actor, "manual activation via API");
  }

  @Post(":id/suspend")
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE)
  suspend(@Param("id") id: string, @Body() body: { reason?: string }, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.suspend(id, actor, body?.reason);
  }

  @Post(":id/cancel")
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE)
  cancel(@Param("id") id: string, @Body() body: { reason?: string }, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.cancel(id, actor, body?.reason);
  }

  @Post(":id/resume")
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE)
  resume(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.resume(id, actor);
  }

  @Post(":id/renew")
  @RequirePermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE)
  renew(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.subscriptions.renew(id, actor);
  }
}
