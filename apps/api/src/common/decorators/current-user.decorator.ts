import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";

export interface AuthPrincipal {
  userId: string;
  tenantId: string | null;
  email: string;
  isSuperAdmin: boolean;
  permissions: string[];
  roles: string[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthPrincipal => {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthPrincipal }>();
    if (!req.user) {
      throw new Error("@CurrentUser used on an unauthenticated route");
    }
    return req.user;
  },
);
