import { IsEmail, IsNotEmpty, IsString, MinLength } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class LoginDto {
  @ApiProperty({ example: "admin@mindeye.local" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "ChangeMe!123" })
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class RefreshDto {
  @ApiProperty({ description: "Refresh token (or sent via HttpOnly cookie)" })
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}
