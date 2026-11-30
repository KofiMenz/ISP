/**
 * Canonical permission keys enforced by the API.
 * Frontend hiding is UX only — the API checks these on every request.
 */
export const PERMISSIONS = {
  // Platform / super admin
  PLATFORM_TENANTS_READ: "platform.tenants.read",
  PLATFORM_TENANTS_WRITE: "platform.tenants.write",
  PLATFORM_USERS_READ: "platform.users.read",
  PLATFORM_MONITORING_READ: "platform.monitoring.read",

  // Tenant administration
  TENANT_SETTINGS_READ: "tenant.settings.read",
  TENANT_SETTINGS_WRITE: "tenant.settings.write",
  STAFF_READ: "staff.read",
  STAFF_WRITE: "staff.write",

  // Customers
  CUSTOMERS_READ: "customers.read",
  CUSTOMERS_WRITE: "customers.write",
  CUSTOMERS_DELETE: "customers.delete",
  CUSTOMERS_SUSPEND: "customers.suspend",
  CUSTOMERS_EXPORT: "customers.export",

  // Packages & subscriptions
  PACKAGES_READ: "packages.read",
  PACKAGES_WRITE: "packages.write",
  SUBSCRIPTIONS_READ: "subscriptions.read",
  SUBSCRIPTIONS_WRITE: "subscriptions.write",

  // Vouchers
  VOUCHERS_READ: "vouchers.read",
  VOUCHERS_WRITE: "vouchers.write",
  VOUCHERS_PRINT: "vouchers.print",

  // Billing
  PAYMENTS_READ: "payments.read",
  PAYMENTS_WRITE: "payments.write",
  PAYMENTS_REFUND: "payments.refund",
  INVOICES_READ: "invoices.read",
  INVOICES_WRITE: "invoices.write",
  REPORTS_FINANCIAL_READ: "reports.financial.read",

  // Network
  ROUTERS_READ: "routers.read",
  ROUTERS_WRITE: "routers.write",
  ROUTERS_CREDENTIALS_WRITE: "routers.credentials.write",
  SESSIONS_READ: "sessions.read",
  SESSIONS_WRITE: "sessions.write", // disconnect etc.
  NETWORK_MONITOR_READ: "network.monitor.read",

  // RADIUS
  RADIUS_READ: "radius.read",
  RADIUS_WRITE: "radius.write",

  // Agents & resellers
  AGENTS_READ: "agents.read",
  AGENTS_WRITE: "agents.write",
  RESELLERS_READ: "resellers.read",
  RESELLERS_WRITE: "resellers.write",
  COMMISSIONS_READ: "commissions.read",
  COMMISSIONS_WRITE: "commissions.write",

  // Notifications
  NOTIFICATIONS_READ: "notifications.read",
  NOTIFICATIONS_WRITE: "notifications.write",

  // Customer self-service (portal)
  PORTAL_ACCOUNT_READ: "portal.account.read",
  PORTAL_ACCOUNT_WRITE: "portal.account.write",
  PORTAL_PURCHASE: "portal.purchase",
  PORTAL_VOUCHER_REDEEM: "portal.voucher.redeem",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** System role names — match Prisma Role.name values. */
export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ISP_OWNER: "ISP_OWNER",
  ADMINISTRATOR: "ADMINISTRATOR",
  ACCOUNTANT: "ACCOUNTANT",
  NETWORK_ENGINEER: "NETWORK_ENGINEER",
  SALES_AGENT: "SALES_AGENT",
  CUSTOMER: "CUSTOMER",
  RESELLER: "RESELLER",
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];

/** Default permission sets per role. Tenant owners can customize via RolePermission rows. */
export const ROLE_PERMISSION_MAP: Record<RoleName, PermissionKey[]> = {
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS),
  [ROLES.ISP_OWNER]: Object.values(PERMISSIONS).filter(
    (p) => !p.startsWith("platform."),
  ),
  [ROLES.ADMINISTRATOR]: [
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.CUSTOMERS_WRITE,
    PERMISSIONS.PACKAGES_READ,
    PERMISSIONS.SUBSCRIPTIONS_READ,
    PERMISSIONS.VOUCHERS_READ,
    PERMISSIONS.VOUCHERS_WRITE,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.INVOICES_READ,
    PERMISSIONS.ROUTERS_READ,
    PERMISSIONS.SESSIONS_READ,
    PERMISSIONS.NETWORK_MONITOR_READ,
    PERMISSIONS.AGENTS_READ,
    PERMISSIONS.RESELLERS_READ,
    PERMISSIONS.REPORTS_FINANCIAL_READ,
    PERMISSIONS.TENANT_SETTINGS_READ,
    PERMISSIONS.STAFF_READ,
  ],
  [ROLES.ACCOUNTANT]: [
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_WRITE,
    PERMISSIONS.INVOICES_READ,
    PERMISSIONS.INVOICES_WRITE,
    PERMISSIONS.REPORTS_FINANCIAL_READ,
  ],
  [ROLES.NETWORK_ENGINEER]: [
    PERMISSIONS.ROUTERS_READ,
    PERMISSIONS.ROUTERS_WRITE,
    PERMISSIONS.ROUTERS_CREDENTIALS_WRITE,
    PERMISSIONS.SESSIONS_READ,
    PERMISSIONS.SESSIONS_WRITE,
    PERMISSIONS.NETWORK_MONITOR_READ,
    PERMISSIONS.RADIUS_READ,
    PERMISSIONS.CUSTOMERS_READ,
  ],
  [ROLES.SALES_AGENT]: [
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.CUSTOMERS_WRITE,
    PERMISSIONS.VOUCHERS_READ,
    PERMISSIONS.VOUCHERS_WRITE,
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_WRITE,
  ],
  [ROLES.CUSTOMER]: [
    PERMISSIONS.PORTAL_ACCOUNT_READ,
    PERMISSIONS.PORTAL_ACCOUNT_WRITE,
    PERMISSIONS.PORTAL_PURCHASE,
    PERMISSIONS.PORTAL_VOUCHER_REDEEM,
  ],
  [ROLES.RESELLER]: [
    PERMISSIONS.PORTAL_ACCOUNT_READ,
    PERMISSIONS.VOUCHERS_READ,
    PERMISSIONS.VOUCHERS_WRITE,
    PERMISSIONS.COMMISSIONS_READ,
    PERMISSIONS.CUSTOMERS_READ,
    PERMISSIONS.CUSTOMERS_WRITE,
  ],
};
