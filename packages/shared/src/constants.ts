export const APP_NAME = "MindsEYE ISP Billing";
export const APP_OWNER = "MindsEYE Cr8tive Ltd.";
export const DEFAULT_CURRENCY = "GHS";
export const DEFAULT_TIMEZONE = "Africa/Accra";
export const DEFAULT_LANGUAGE = "en";
export const SUPPORTED_CURRENCIES = ["GHS", "USD", "EUR", "GBP", "NGN", "XOF", "KES"] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const API_PREFIX = "api/v1";
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 20,
  MAX_LIMIT: 200,
} as const;

export const VOUCHER_CODE_LENGTH = 12;
export const VOUCHER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I confusion

export const SUBSCRIPTION_STATUSES = [
  "PENDING",
  "ACTIVE",
  "EXPIRED",
  "SUSPENDED",
  "CANCELLED",
] as const;

export const PAYMENT_STATUSES = [
  "PENDING",
  "PROCESSING",
  "SUCCESS",
  "FAILED",
  "REFUNDED",
  "CANCELLED",
] as const;

export const ROUTER_MANUFACTURERS = [
  "MIKROTIK",
  "UBNT_UNIFI",
  "TP_LINK_OMADA",
  "RUIJIE_REYEE",
  "GENERIC",
] as const;
