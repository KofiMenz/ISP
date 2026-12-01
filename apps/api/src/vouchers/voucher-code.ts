import { randomInt, createHash } from "crypto";
import { VOUCHER_ALPHABET, VOUCHER_CODE_LENGTH } from "@mindeye/shared";

/** Cryptographically secure voucher code: groups of 4, e.g. "K7P2-9QXM-TR4B". */
export function generateVoucherCode(): string {
  const chars: string[] = [];
  for (let i = 0; i < VOUCHER_CODE_LENGTH; i++) {
    chars.push(VOUCHER_ALPHABET[randomInt(VOUCHER_ALPHABET.length)]);
  }
  const raw = chars.join("");
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

export function voucherCodeHash(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export function normalizeVoucherCode(code: string): string {
  return code.trim().toUpperCase();
}
