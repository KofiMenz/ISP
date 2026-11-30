import { validateEnv } from "./configuration";

describe("validateEnv", () => {
  const base = {
    DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    JWT_ACCESS_SECRET: "a".repeat(32),
    JWT_REFRESH_SECRET: "b".repeat(32),
    CREDENTIAL_ENCRYPTION_KEY: "c".repeat(64),
  };

  it("accepts a valid minimal environment", () => {
    const env = validateEnv(base);
    expect(env.API_PORT).toBe(4000);
    expect(env.TZ).toBe("Africa/Accra");
    expect(env.DEFAULT_CURRENCY).toBe("GHS");
  });

  it("rejects missing DATABASE_URL", () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: "" })).toThrow(
      /DATABASE_URL/,
    );
  });

  it("rejects weak JWT secrets", () => {
    expect(() =>
      validateEnv({ ...base, JWT_ACCESS_SECRET: "short" }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it("rejects non-hex encryption key of wrong length", () => {
    expect(() =>
      validateEnv({ ...base, CREDENTIAL_ENCRYPTION_KEY: "z".repeat(64) }),
    ).toThrow(/CREDENTIAL_ENCRYPTION_KEY/);
  });
});
