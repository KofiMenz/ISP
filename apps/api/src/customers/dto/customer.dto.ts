import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { paginationQuerySchema } from "@mindeye/shared";
import { z } from "zod";

export class CreateCustomerDto {
  @ApiProperty({ example: "Kwame Mensah" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  fullName!: string;

  @ApiProperty({ example: "+233244123456" })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[+0-9][0-9\s()-]{6,19}$/, { message: "Invalid phone number" })
  phone!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional({ enum: ["HOME", "BUSINESS", "RESIDENTIAL", "COMMERCIAL", "OTHER"], default: "HOME" })
  @IsOptional()
  @IsIn(["HOME", "BUSINESS", "RESIDENTIAL", "COMMERCIAL", "OTHER"])
  category?: "HOME" | "BUSINESS" | "RESIDENTIAL" | "COMMERCIAL" | "OTHER";

  @ApiPropertyOptional({ description: "Location id" })
  @IsOptional()
  @IsString()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[+0-9][0-9\s()-]{6,19}$/)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(["HOME", "BUSINESS", "RESIDENTIAL", "COMMERCIAL", "OTHER"])
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListCustomersQueryDto {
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
  @ApiPropertyOptional({ enum: ["ACTIVE", "SUSPENDED", "EXPIRED", "CLOSED"] })
  @IsOptional()
  @IsIn(["ACTIVE", "SUSPENDED", "EXPIRED", "CLOSED"])
  status?: "ACTIVE" | "SUSPENDED" | "EXPIRED" | "CLOSED";
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  locationId?: string;
}

export const importCustomersSchema = z.object({
  customers: z
    .array(
      z.object({
        fullName: z.string().min(1).max(160),
        phone: z.string().min(7).max(20),
        email: z.string().email().optional().or(z.literal("")),
        address: z.string().max(300).optional(),
        category: z.enum(["HOME", "BUSINESS", "RESIDENTIAL", "COMMERCIAL", "OTHER"]).optional(),
        notes: z.string().optional(),
      }),
    )
    .min(1)
    .max(5000),
});

export { paginationQuerySchema };
