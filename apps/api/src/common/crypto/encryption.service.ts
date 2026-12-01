import { Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

/**
 * AES-256-GCM encryption for sensitive-at-rest fields (router credentials,
 * RADIUS secrets, PII). Key comes from CREDENTIAL_ENCRYPTION_KEY (64 hex).
 * Output format: base64(iv).base64(authTag).base64(ciphertext)
 */
@Injectable()
export class EncryptionService {
  private get key(): Buffer {
    const hex = process.env.CREDENTIAL_ENCRYPTION_KEY;
    if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
      throw new Error("CREDENTIAL_ENCRYPTION_KEY must be 64 hex chars");
    }
    return Buffer.from(hex, "hex");
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [iv, tag, ct].map((b) => b.toString("base64")).join(".");
  }

  decrypt(payload: string): string {
    const [ivB64, tagB64, ctB64] = payload.split(".");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      this.key,
      Buffer.from(ivB64, "base64"),
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(ctB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  }

  /** SHA-256 hex — for lookup hashes (voucher codes, refresh tokens). */
  static sha256(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }
}
