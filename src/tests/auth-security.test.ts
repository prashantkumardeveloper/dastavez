import { describe, expect, it } from "vitest";
import { hashPassword, hashToken, verifyPassword } from "@/lib/server/password";

describe("Server Password Hashing & Token Integrity", () => {
  it("hashes and verifies passwords via Argon2id and rejects wrong passwords", async () => {
    const { hash, salt } = await hashPassword("SuperSecretLogin#1");
    expect(hash).not.toContain("SuperSecretLogin");
    expect(await verifyPassword("SuperSecretLogin#1", hash, salt)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash, salt)).toBe(false);
  });

  it("produces deterministic SHA-256 token hashes", () => {
    const h1 = hashToken("raw-session-token-xyz");
    const h2 = hashToken("raw-session-token-xyz");
    const h3 = hashToken("different-token");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1.length).toBe(64);
  });
});
