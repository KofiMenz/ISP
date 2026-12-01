import { SetMetadata } from "@nestjs/common";
import type { PermissionKey } from "@mindeye/shared";

export const IS_PUBLIC_KEY = "isPublic";
export const REQUIRED_PERMISSIONS_KEY = "requiredPermissions";

/** Marks a route as reachable without authentication. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Requires the caller to hold ALL listed permissions. */
export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);
