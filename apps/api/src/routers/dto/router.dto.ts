import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ROUTER_MANUFACTURERS } from "@mindeye/shared";

export class CreateRouterDto {
  @ApiProperty({ example: "Main Hotspot Router" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: ROUTER_MANUFACTURERS })
  @IsIn(ROUTER_MANUFACTURERS as unknown as string[])
  manufacturer!: (typeof ROUTER_MANUFACTURERS)[number];

  @ApiProperty({ example: "192.168.88.1", description: "IP address or hostname" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(253)
  host!: string;

  @ApiPropertyOptional({ default: 8728, description: "API port (8728 plain, 8729 TLS for RouterOS)" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  @Type(() => Number)
  apiPort?: number;

  @ApiPropertyOptional({ example: "RB750r2 hEX" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ description: "API username", example: "mindeye-api" })
  @IsString()
  @IsNotEmpty()
  apiUsername!: string;

  @ApiProperty({ description: "API password — stored AES-256-GCM encrypted, never returned" })
  @IsString()
  @IsNotEmpty()
  apiPassword!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  apiSecret?: string;
}

export class UpdateRouterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  host?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  @Type(() => Number)
  apiPort?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: "Rotate API username" })
  @IsOptional()
  @IsString()
  apiUsername?: string;

  @ApiPropertyOptional({ description: "Rotate API password" })
  @IsOptional()
  @IsString()
  apiPassword?: string;
}

export class ListRoutersQueryDto {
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
  @ApiPropertyOptional({ enum: ROUTER_MANUFACTURERS })
  @IsOptional()
  @IsIn(ROUTER_MANUFACTURERS as unknown as string[])
  manufacturer?: string;
  @ApiPropertyOptional({ enum: ["ONLINE", "OFFLINE", "DEGRADED", "UNKNOWN"] })
  @IsOptional()
  @IsIn(["ONLINE", "OFFLINE", "DEGRADED", "UNKNOWN"])
  status?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationId?: string;
}
