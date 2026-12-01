import { EncryptionService } from "./encryption.service";
import { PasswordService } from "./password.service";

describe("EncryptionService", () => {
  const OLD = process.env.CREDENTIAL_ENCRYPTION_KEY;
  beforeAll(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = "a".repeat(64);
  });
  afterAll(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = OLD;
  });

  it("round-trips plaintext", () => {
    const svc = new EncryptionService();
    const secret = "mikrotik-admin-password-123";
    const enc = svc.encrypt(secret);
    expect(enc).not.toContain(secret);
    expect(svc.decrypt(enc)).toBe(secret);
  });

  it("produces different ciphertexts for same input (random IV)", () => {
    const svc = new EncryptionService();
    expect(svc.encrypt("same")).not.toBe(svc.encrypt("same"));
  });

  it("rejects tampered ciphertext", () => {
    const svc = new EncryptionService();
    const enc = svc.encrypt("data");
    const parts = enc.split(".");
    parts[2] = Buffer.from("tampered").toString("base64");
    expect(() => svc.decrypt(parts.join("."))).toThrow();
  });

  it("sha256 is deterministic", () => {
    expect(EncryptionService.sha256("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("PasswordService (Argon2id)", () => {
  it("hashes and verifies passwords", async () => {
    const svc = new PasswordService();
    const hash = await svc.hash("correct horse battery staple");
    expect(hash).not.toContain("correct horse");
    await expect(svc.verify(hash, "correct horse battery staple")).resolves.toBe(true);
    await expect(svc.verify(hash, "wrong")).resolves.toBe(false);
  });
});
