import {
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  IsInt,
  Min,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { paginationQuerySchema } from "@mindeye/shared";

export class CreateUserDto {
  @ApiProperty({ example: "staff@isp.example.com" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "Ama Serwaa" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: "SecurePass!2026", minLength: 10 })
  @IsString()
  @MinLength(10)
  password!: string;

  @ApiPropertyOptional({ example: "+233241234567" })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: ["ADMINISTRATOR"], description: "Role names to assign" })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  roles!: string[];
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: ["ACTIVE", "SUSPENDED", "INVITED"] })
  @IsOptional()
  @IsIn(["ACTIVE", "SUSPENDED", "INVITED"])
  status?: "ACTIVE" | "SUSPENDED" | "INVITED";

  @ApiPropertyOptional({ description: "Replace role assignments" })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  roles?: string[];
}

export class ResetPasswordDto {
  @ApiProperty({ example: "NewSecurePass!2026", minLength: 10 })
  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class ListUsersQueryDto {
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
  @ApiPropertyOptional({ enum: ["ACTIVE", "SUSPENDED", "INVITED"] })
  @IsOptional()
  @IsIn(["ACTIVE", "SUSPENDED", "INVITED"])
  status?: "ACTIVE" | "SUSPENDED" | "INVITED";
}

export { paginationQuerySchema };
