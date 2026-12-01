import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PaymentMethod } from "@mindeye/database";
import { PortalService } from "./portal.service";
import { Public } from "../common/decorators/auth.decorators";
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from "class-validator";

class RedeemDto {
  @IsString() @MinLength(4) code!: string;
  @IsOptional() @IsString() phone?: string;
}

class RegisterDto {
  @IsString() @MinLength(2) fullName!: string;
  @IsString() @MinLength(10) phone!: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() address?: string;
}

class PurchaseDto {
  @IsString() phone!: string;
  @IsString() packageId!: string;
  @IsEnum(PaymentMethod) method!: PaymentMethod;
}

/** Captive portal / customer self-service portal — public, tenant-scoped by slug. */
@ApiTags("Portal")
@Controller("portal")
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Public()
  @Get(":slug/config")
  @ApiOperation({ summary: "Portal bootstrap: branding + active packages" })
  config(@Param("slug") slug: string) {
    return this.portal.config(slug);
  }

  @Public()
  @Post(":slug/vouchers/redeem")
  redeem(@Param("slug") slug: string, @Body() dto: RedeemDto) {
    return this.portal.redeemVoucher(slug, dto.code, dto.phone);
  }

  @Public()
  @Post(":slug/register")
  register(@Param("slug") slug: string, @Body() dto: RegisterDto) {
    return this.portal.register(slug, dto);
  }

  @Public()
  @Get(":slug/status")
  status(@Param("slug") slug: string, @Query("phone") phone: string) {
    return this.portal.status(slug, phone);
  }

  @Public()
  @Post(":slug/purchase")
  purchase(
    @Param("slug") slug: string,
    @Body() dto: PurchaseDto,
    @Headers("x-forwarded-for") ip?: string,
  ) {
    void ip;
    return this.portal.purchase(slug, dto);
  }
}
