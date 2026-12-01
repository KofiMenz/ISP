import { generateVoucherCode, normalizeVoucherCode, voucherCodeHash } from "./voucher-code";

describe("voucher-code", () => {
  it("generates codes in XXXX-XXXX-XXXX format from the safe alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateVoucherCode();
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      // no ambiguous chars (0/O, 1/I excluded from alphabet)
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it("produces unique codes (no duplicates in 5000 draws)", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) seen.add(generateVoucherCode());
    expect(seen.size).toBe(5000);
  });

  it("hash is case/format-insensitive after normalization", () => {
    const a = voucherCodeHash(normalizeVoucherCode("k7p2-9qxm-tr4b"));
    const b = voucherCodeHash(normalizeVoucherCode("K7P2-9QXM-TR4B"));
    expect(a).toBe(b);
  });
});
