import { Body, Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { LoginDto, RefreshDto, MfaCodeDto, ForgotPasswordDto, ResetPasswordDto } from "./dto/auth.dto";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { Public } from "../common/decorators/auth.decorators";
import { Throttle } from "@nestjs/throttler";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("login")
  @ApiOperation({ summary: "Staff login — returns access token + sets HttpOnly cookies" })
  login(@Body() dto: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.login(dto, req, res);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("refresh")
  @ApiOperation({ summary: "Rotate refresh token and issue a new access token" })
  @ApiCookieAuth("refresh_token")
  refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.refresh(dto?.refreshToken, req, res);
  }

  @Public()
  @Post("logout")
  @ApiOperation({ summary: "Revoke refresh session and clear cookies" })
  logout(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.logout(dto?.refreshToken, req, res);
  }

  @Get("me")
  @ApiOperation({ summary: "Current authenticated principal" })
  @ApiCookieAuth("access_token")
  me(@CurrentUser() user: AuthPrincipal) {
    return this.auth.me(user);
  }

  // ---- MFA ----

  @Post("mfa/setup")
  @ApiOperation({ summary: "Generate a pending TOTP secret + otpauth URL" })
  mfaSetup(@CurrentUser() user: AuthPrincipal) {
    return this.auth.mfaSetup(user.userId);
  }

  @Post("mfa/enable")
  @ApiOperation({ summary: "Enable MFA by verifying a TOTP code" })
  mfaEnable(@CurrentUser() user: AuthPrincipal, @Body() dto: MfaCodeDto) {
    return this.auth.mfaEnable(user.userId, dto.code);
  }

  @Post("mfa/disable")
  @ApiOperation({ summary: "Disable MFA (requires current TOTP code)" })
  mfaDisable(@CurrentUser() user: AuthPrincipal, @Body() dto: MfaCodeDto) {
    return this.auth.mfaDisable(user.userId, dto.code);
  }

  // ---- Password reset ----

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("forgot-password")
  @ApiOperation({ summary: "Request a password reset link (always 200)" })
  forgot(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post("reset-password")
  @ApiOperation({ summary: "Reset password with emailed token" })
  reset(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.newPassword);
  }

  // ---- Sessions ----

  @Get("sessions")
  @ApiOperation({ summary: "List active sessions for current user" })
  sessions(@CurrentUser() user: AuthPrincipal) {
    return this.auth.listSessions(user.userId);
  }

  @Post("sessions/:id/revoke")
  @ApiOperation({ summary: "Revoke one of your sessions" })
  revokeSession(@CurrentUser() user: AuthPrincipal, @Param("id") id: string) {
    return this.auth.revokeSession(user.userId, id);
  }

  @Post("sessions/revoke-others")
  @ApiOperation({ summary: "Revoke all sessions except the current one" })
  revokeOthers(@CurrentUser() user: AuthPrincipal, @Req() req: Request) {
    return this.auth.revokeOtherSessions(user.userId, this.cookieToken(req));
  }

  private cookieToken(req: Request): string | undefined {
    return (req as Request & { cookies?: Record<string, string> }).cookies?.["refresh_token"];
  }
}
