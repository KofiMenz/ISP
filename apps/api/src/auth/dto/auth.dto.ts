import { IsEmail, IsNotEmpty, IsOptional, IsString, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class LoginDto {
  @ApiProperty({ example: "admin@mindeye.local" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "ChangeMe!123" })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiProperty({ required: false, description: "TOTP code — required when MFA is enabled" })
  @IsString()
  @IsOptional()
  mfaCode?: string;
}

export class MfaCodeDto {
  @ApiProperty({ example: "123456" })
  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: "admin@mindeye.local" })
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({ example: "NewStr0ng!Pass" })
  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class RefreshDto {
  @ApiProperty({ required: false, description: "Refresh token (or sent via HttpOnly cookie)" })
  @IsString()
  @IsOptional()
  refreshToken?: string;
}
