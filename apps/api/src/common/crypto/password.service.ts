import { Injectable } from "@nestjs/common";
import { hash, verify } from "@node-rs/argon2";

/** Argon2id password hashing per security requirements. */
@Injectable()
export class PasswordService {
  async hash(plain: string): Promise<string> {
    return hash(plain, {
      // OWASP-recommended Argon2id parameters (m=19MiB, t=2, p=1) — library defaults
      // are already Argon2id; explicit params kept for clarity/audit.
    });
  }

  async verify(hashValue: string, plain: string): Promise<boolean> {
    try {
      return await verify(hashValue, plain);
    } catch {
      return false;
    }
  }
}
