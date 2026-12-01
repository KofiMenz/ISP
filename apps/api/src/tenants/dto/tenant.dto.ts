import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateTenantDto {
  @ApiProperty({ example: "SwiftNet ISP Ltd." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: "swiftnet" })
  @IsString()
  @Matches(/^[a-z0-9-]+$/, { message: "slug must be lowercase letters, numbers and hyphens" })
  slug!: string;

  @ApiPropertyOptional({ example: "pro", default: "standard" })
  @IsOptional()
  @IsString()
  plan?: string;

  @ApiPropertyOptional({ default: "Africa/Accra" })
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional({ default: "GHS" })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: "Initial ISP owner account" })
  @IsOptional()
  owner?: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
  };
}

export class UpdateTenantDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ enum: ["TRIAL", "ACTIVE", "SUSPENDED", "CANCELLED"] })
  @IsOptional()
  @IsIn(["TRIAL", "ACTIVE", "SUSPENDED", "CANCELLED"])
  status?: "TRIAL" | "ACTIVE" | "SUSPENDED" | "CANCELLED";

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  plan?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timezone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ description: "Branding JSON: logoUrl, colors, portal template" })
  @IsOptional()
  brandingJson?: Record<string, unknown>;
}
