import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type, Transform } from "class-transformer";

const PACKAGE_TYPES = [
  "HOURLY", "DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "ANNUAL",
  "DATA_BASED", "UNLIMITED", "CUSTOM",
] as const;
const SERVICE_TYPES = ["HOTSPOT", "PPPOE", "BOTH"] as const;

export class CreatePackageDto {
  @ApiProperty({ example: "Home Monthly 10Mbps" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ enum: PACKAGE_TYPES })
  @IsIn(PACKAGE_TYPES as unknown as string[])
  type!: (typeof PACKAGE_TYPES)[number];

  @ApiProperty({ example: 50, description: "Price in package currency" })
  @IsNumber()
  @IsPositive()
  price!: number;

  @ApiPropertyOptional({ default: "GHS" })
  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @ApiPropertyOptional({ description: "Duration in minutes (null for data-based)" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  durationMinutes?: number;

  @ApiPropertyOptional({ description: "Data cap in bytes (null = unlimited)" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  dataLimitBytes?: number;

  @ApiPropertyOptional({ example: 10240, description: "Download speed in Kbps" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  downloadKbps?: number;

  @ApiPropertyOptional({ example: 5120, description: "Upload speed in Kbps" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  uploadKbps?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  deviceLimit?: number;

  @ApiPropertyOptional({ description: "Validity window in days after activation" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  validityDays?: number;

  @ApiPropertyOptional({ enum: SERVICE_TYPES, default: "HOTSPOT" })
  @IsOptional()
  @IsIn(SERVICE_TYPES as unknown as string[])
  serviceType?: (typeof SERVICE_TYPES)[number];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  autoRenew?: boolean;

  @ApiPropertyOptional({ type: [String], description: "Router IDs this package applies to" })
  @IsOptional()
  @IsString({ each: true })
  applicableRouterIds?: string[];
}

export class UpdatePackageDto extends CreatePackageDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  declare isActive?: boolean;
}

export class ListPackagesQueryDto {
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
  search?: string;
  @ApiPropertyOptional({ enum: PACKAGE_TYPES })
  @IsOptional()
  @IsIn(PACKAGE_TYPES as unknown as string[])
  type?: string;
  @ApiPropertyOptional({ enum: SERVICE_TYPES })
  @IsOptional()
  @IsIn(SERVICE_TYPES as unknown as string[])
  serviceType?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  isActive?: boolean;
}
