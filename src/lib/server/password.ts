import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { argon2id } from "hash-wasm";

const SERVER_ARGON2_PARAMS = {
  parallelism: 1,
  iterations: 3,
  memorySize: 32768, // 32 MiB server-side password hash
  hashLength: 32,
};

export async function hashPassword(password: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = randomBytes(16);
  const salt = saltBytes.toString("base64");
  const hashBytes = await argon2id({
    password,
    salt: saltBytes,
    ...SERVER_ARGON2_PARAMS,
    outputType: "binary",
  });
  return {
    hash: Buffer.from(hashBytes).toString("base64"),
    salt,
  };
}

export async function verifyPassword(
  password: string,
  storedHashBase64: string,
  storedSaltBase64: string
): Promise<boolean> {
  try {
    const saltBytes = Buffer.from(storedSaltBase64, "base64");
    const derivedBytes = await argon2id({
      password,
      salt: saltBytes,
      ...SERVER_ARGON2_PARAMS,
      outputType: "binary",
    });
    const expected = Buffer.from(storedHashBase64, "base64");
    const actual = Buffer.from(derivedBytes);
    if (expected.length !== actual.length) return false;
    return timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}
