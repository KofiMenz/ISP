import {
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { randomBytes } from "crypto";
import type { Request, Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "../common/crypto/password.service";
import { EncryptionService } from "../common/crypto/encryption.service";
import type { LoginDto } from "./dto/auth.dto";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";
import { generateTotpSecret, otpauthUri, verifyTotp } from "./totp";
import { NotificationsService } from "../notifications/notifications.service";
import { NotificationChannel } from "@mindeye/database";

const REFRESH_COOKIE = "refresh_token";
const ACCESS_COOKIE = "access_token";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
    private readonly encryption: EncryptionService,
    private readonly notifications: NotificationsService,
  ) {}

  async login(dto: LoginDto, req: Request, res: Response) {
    const user = await this.prisma.user.findFirst({
      where: { email: dto.email.toLowerCase(), deletedAt: null },
      include: {
        roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } },
      },
    });
    if (!user) throw new UnauthorizedException("Invalid credentials");

    const ok = await this.passwords.verify(user.passwordHash, dto.password);
    if (!ok) throw new UnauthorizedException("Invalid credentials");
    if (user.status !== "ACTIVE") {
      throw new UnauthorizedException(`Account is ${user.status.toLowerCase()}`);
    }
    if (user.mfaEnabled) {
      if (!dto.mfaCode) throw new UnauthorizedException("MFA code required");
      const secret = this.encryption.decrypt(user.mfaSecret!);
      if (!verifyTotp(secret, dto.mfaCode)) {
        throw new UnauthorizedException("Invalid MFA code");
      }
    }

    const { accessToken, refreshToken, principal } = await this.issueTokens(user, req);
    this.setCookies(res, accessToken, refreshToken);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.prisma.auditLog.create({
      data: {
        tenantId: user.tenantId,
        userId: user.id,
        action: "auth.login",
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      },
    });

    return { user: this.publicUser(principal), accessToken, refreshToken };
  }

  async refresh(refreshToken: string | undefined, req: Request, res: Response) {
    const token = refreshToken ?? this.cookieValue(req, REFRESH_COOKIE);
    if (!token) throw new UnauthorizedException("Missing refresh token");

    const tokenHash = EncryptionService.sha256(token);
    const session = await this.prisma.userSession.findUnique({
      where: { refreshToken: tokenHash },
      include: {
        user: {
          include: {
            roles: {
              include: { role: { include: { permissions: { include: { permission: true } } } } },
            },
          },
        },
      },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }
    if (session.user.status !== "ACTIVE") {
      throw new UnauthorizedException("Account is not active");
    }

    // Rotate: revoke old session, issue new pair
    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    const { accessToken, refreshToken: newRefresh, principal } = await this.issueTokens(
      session.user,
      req,
    );
    this.setCookies(res, accessToken, newRefresh);
    return { user: this.publicUser(principal), accessToken, refreshToken: newRefresh };
  }

  async logout(refreshToken: string | undefined, req: Request, res: Response) {
    const token = refreshToken ?? this.cookieValue(req, REFRESH_COOKIE);
    if (token) {
      await this.prisma.userSession.updateMany({
        where: { refreshToken: EncryptionService.sha256(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.clearCookie(ACCESS_COOKIE, { path: "/" });
    res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
    return { success: true };
  }

  async me(principal: AuthPrincipal) {
    const user = await this.prisma.user.findUnique({
      where: { id: principal.userId },
      include: { roles: { include: { role: true } } },
    });
    if (!user) throw new UnauthorizedException("User not found");
    return {
      ...this.publicUser({
        ...principal,
        roles: user.roles.map((ur) => ur.role.name),
      }),
      mfaEnabled: user.mfaEnabled,
    };
  }

  // ---- MFA (TOTP) ----

  /** Generate a pending TOTP secret (encrypted at rest, not yet enabled). */
  async mfaSetup(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.mfaEnabled) throw new UnauthorizedException("MFA already enabled");
    const secret = generateTotpSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecret: this.encryption.encrypt(secret) },
    });
    return {
      secret,
      otpauthUrl: otpauthUri(secret, user.email),
      message: "Scan the otpauth URL with your authenticator app, then call /auth/mfa/enable with a code.",
    };
  }

  async mfaEnable(userId: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.mfaSecret) throw new UnauthorizedException("Run /auth/mfa/setup first");
    const secret = this.encryption.decrypt(user.mfaSecret);
    if (!verifyTotp(secret, code)) throw new UnauthorizedException("Invalid MFA code");
    await this.prisma.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
    await this.prisma.auditLog.create({
      data: { tenantId: user.tenantId, userId, action: "auth.mfa.enable" },
    });
    return { mfaEnabled: true };
  }

  async mfaDisable(userId: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.mfaEnabled || !user.mfaSecret) return { mfaEnabled: false };
    const secret = this.encryption.decrypt(user.mfaSecret);
    if (!verifyTotp(secret, code)) throw new UnauthorizedException("Invalid MFA code");
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecret: null },
    });
    await this.prisma.auditLog.create({
      data: { tenantId: user.tenantId, userId, action: "auth.mfa.disable" },
    });
    return { mfaEnabled: false };
  }

  // ---- Password reset ----

  /** Always returns success — never reveals whether the email exists. */
  async forgotPassword(email: string) {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null, status: "ACTIVE" },
    });
    if (user) {
      const token = randomBytes(32).toString("base64url");
      await this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: EncryptionService.sha256(token),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      });
      const webUrl = process.env.WEB_URL ?? "http://localhost:3000";
      const link = `${webUrl}/reset-password?token=${token}`;
      if (user.tenantId) {
        await this.notifications
          .send(user.tenantId, {
            channel: NotificationChannel.EMAIL,
            recipient: user.email,
            subject: "Reset your MindsEYE password",
            body: `Reset your password: ${link}\nThis link expires in 30 minutes. If you did not request this, ignore this email.`,
          })
          .catch((err) => this.logger.warn(`Reset email failed for ${user.email}: ${err}`));
      } else {
        this.logger.warn(`Password reset requested for tenantless user ${user.email} — no notification channel`);
      }
    }
    return { message: "If that email is registered, a reset link has been sent." };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = EncryptionService.sha256(token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new UnauthorizedException("Invalid or expired reset token");
    }
    const passwordHash = await this.passwords.hash(newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.userSession.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.prisma.auditLog.create({
      data: { tenantId: record.user.tenantId, userId: record.userId, action: "auth.password.reset" },
    });
    return { success: true };
  }

  // ---- Sessions ----

  async listSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.userSession.findFirst({ where: { id: sessionId, userId } });
    if (!session) throw new UnauthorizedException("Session not found");
    await this.prisma.userSession.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
    return { success: true };
  }

  async revokeOtherSessions(userId: string, currentRefreshToken?: string) {
    const currentHash = currentRefreshToken ? EncryptionService.sha256(currentRefreshToken) : null;
    await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentHash ? { refreshToken: { not: currentHash } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  // ---- internals ----

  private async issueTokens(
    user: {
      id: string;
      email: string;
      tenantId: string | null;
      isSuperAdmin: boolean;
      roles: { role: { name: string; permissions: { permission: { key: string } }[] } }[];
    },
    req: Request,
  ) {
    const roles = user.roles.map((ur) => ur.role.name);
    const permissions = [
      ...new Set(
        user.roles.flatMap((ur) => ur.role.permissions.map((rp) => rp.permission.key)),
      ),
    ];

    const principal: AuthPrincipal = {
      userId: user.id,
      email: user.email,
      tenantId: user.tenantId,
      isSuperAdmin: user.isSuperAdmin,
      roles,
      permissions,
    };

    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        tenantId: user.tenantId,
        isSuperAdmin: user.isSuperAdmin,
        roles,
        permissions,
      },
      {
        secret: this.config.get<string>("jwt.accessSecret"),
        expiresIn: this.config.get<string>("jwt.accessTtl") ?? "15m",
      },
    );

    const refreshToken = randomBytes(48).toString("base64url");
    const refreshTtl = this.config.get<string>("jwt.refreshTtl") ?? "7d";
    const ttlMs = this.parseTtl(refreshTtl);

    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        refreshToken: EncryptionService.sha256(refreshToken),
        userAgent: req.headers["user-agent"],
        ipAddress: req.ip,
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });

    return { accessToken, refreshToken, principal };
  }

  private setCookies(res: Response, accessToken: string, refreshToken: string) {
    const isProd = process.env.NODE_ENV === "production";
    res.cookie(ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 15 * 60 * 1000,
    });
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "strict",
      path: "/api/v1/auth",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private cookieValue(req: Request, name: string): string | undefined {
    return (req as Request & { cookies?: Record<string, string> }).cookies?.[name];
  }

  private parseTtl(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl);
    if (!match) return 7 * 24 * 3600 * 1000;
    const n = Number(match[1]);
    const unit = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2] as "s" | "m" | "h" | "d"];
    return n * unit;
  }

  private publicUser(p: AuthPrincipal) {
    return {
      id: p.userId,
      email: p.email,
      tenantId: p.tenantId,
      isSuperAdmin: p.isSuperAdmin,
      roles: p.roles,
      permissions: p.permissions,
    };
  }
}
