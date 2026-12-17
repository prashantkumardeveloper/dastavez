import { argon2id } from "hash-wasm";
import { bytesToHex, fromBase64, hexToBytes, randomBytes, toArrayBuffer, toBase64, utf8ToBytes } from "./encoding";
import { sha256Hex } from "./aes";

export interface Argon2Params {
  memoryKiB: number;
  iterations: number;
  parallelism: number;
  hashLength?: number;
}

/**
 * OWASP recommended Argon2id baseline parameters for client-side vault KEK derivation.
 */
export const DEFAULT_ARGON2_PARAMS: Argon2Params = {
  memoryKiB: 65536, // 64 MiB
  iterations: 3,
  parallelism: 1,
  hashLength: 32,
};

export const FAST_TEST_ARGON2_PARAMS: Argon2Params = {
  memoryKiB: 1024, // 1 MiB for rapid automated unit testing only
  iterations: 1,
  parallelism: 1,
  hashLength: 32,
};

export function generateSaltBase64(byteLength = 16): string {
  return toBase64(randomBytes(byteLength));
}

export async function deriveKeyArgon2id(
  passphrase: string,
  saltBase64: string,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS
): Promise<Uint8Array> {
  if (!passphrase || passphrase.length < 1) {
    throw new Error("Passphrase must not be empty.");
  }
  const salt = fromBase64(saltBase64);
  if (salt.length < 16) {
    throw new Error("KDF salt must be at least 16 bytes.");
  }

  const derived = await argon2id({
    password: passphrase,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memoryKiB,
    hashLength: params.hashLength ?? 32,
    outputType: "binary",
  });

  return new Uint8Array(derived);
}

/**
 * Generates a high-entropy 256-bit recovery key formatted for printing/offline storage.
 * Format: DAST-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX (64 hex chars / 32 bytes grouped)
 */
export async function generateRecoveryKey(): Promise<{
  formatted: string;
  rawBytes: Uint8Array;
  fingerprint: string;
}> {
  const rawBytes = randomBytes(32);
  const hex = bytesToHex(rawBytes).toUpperCase();
  const groups = hex.match(/.{1,4}/g) ?? [];
  const formatted = `DAST-${groups.join("-")}`;
  const fingerprint = (await sha256Hex(rawBytes)).slice(0, 16).toUpperCase();

  return { formatted, rawBytes, fingerprint };
}

export function normalizeRecoveryKey(input: string): Uint8Array {
  const stripped = input
    .trim()
    .toUpperCase()
    .replace(/^DAST-/, "")
    .replace(/[^0-9A-F]/g, "");

  if (stripped.length !== 64) {
    throw new Error("Invalid recovery key format. Expected 64 hexadecimal characters after DAST-.");
  }
  return hexToBytes(stripped);
}

/**
 * Derives a domain-separated 256-bit Key Encryption Key (KEK) from a Recovery Key using HKDF-SHA256.
 */
export async function deriveRecoveryKek(recoveryKeyFormatted: string): Promise<{
  kek: Uint8Array;
  fingerprint: string;
}> {
  const rawBytes = normalizeRecoveryKey(recoveryKeyFormatted);
  const fingerprint = (await sha256Hex(rawBytes)).slice(0, 16).toUpperCase();

  const ikm = await globalThis.crypto.subtle.importKey(
    "raw",
    toArrayBuffer(rawBytes),
    "HKDF",
    false,
    ["deriveBits"]
  );

  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(utf8ToBytes("dastavez-recovery-kek-v1")),
      info: toArrayBuffer(utf8ToBytes("vault-key-wrap")),
    },
    ikm,
    256
  );

  return {
    kek: new Uint8Array(bits),
    fingerprint,
  };
}
