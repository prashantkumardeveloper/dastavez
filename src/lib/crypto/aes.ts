import {
  bytesToHex,
  bytesToUtf8,
  fromBase64,
  randomBytes,
  toArrayBuffer,
  toBase64,
  utf8ToBytes,
} from "./encoding";

const AES_KEY_BYTES = 32; // 256-bit AES-GCM
const AES_GCM_NONCE_BYTES = 12; // 96-bit NIST recommended nonce

export function generateAesKeyBytes(): Uint8Array {
  return randomBytes(AES_KEY_BYTES);
}

export async function importAesGcmKey(
  rawKeyBytes: Uint8Array,
  usages: KeyUsage[] = ["encrypt", "decrypt"]
): Promise<CryptoKey> {
  if (rawKeyBytes.length !== AES_KEY_BYTES) {
    throw new Error(`AES-256-GCM requires a 32-byte key, received ${rawKeyBytes.length} bytes.`);
  }
  return globalThis.crypto.subtle.importKey(
    "raw",
    toArrayBuffer(rawKeyBytes),
    { name: "AES-GCM", length: 256 },
    false,
    usages
  );
}

export async function encryptBytes(
  rawKeyBytes: Uint8Array,
  plaintext: Uint8Array,
  aad?: Uint8Array
): Promise<{ ciphertext: Uint8Array; nonce: string }> {
  const key = await importAesGcmKey(rawKeyBytes, ["encrypt"]);
  const iv = randomBytes(AES_GCM_NONCE_BYTES);

  const algorithm: AesGcmParams = {
    name: "AES-GCM",
    iv: toArrayBuffer(iv),
    tagLength: 128,
    ...(aad ? { additionalData: toArrayBuffer(aad) } : {}),
  };

  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    algorithm,
    key,
    toArrayBuffer(plaintext)
  );

  return {
    ciphertext: new Uint8Array(encryptedBuffer),
    nonce: toBase64(iv),
  };
}

export async function decryptBytes(
  rawKeyBytes: Uint8Array,
  ciphertext: Uint8Array,
  nonceBase64: string,
  aad?: Uint8Array
): Promise<Uint8Array> {
  const key = await importAesGcmKey(rawKeyBytes, ["decrypt"]);
  const iv = fromBase64(nonceBase64);
  if (iv.length !== AES_GCM_NONCE_BYTES) {
    throw new Error("Invalid AES-GCM nonce length.");
  }

  const algorithm: AesGcmParams = {
    name: "AES-GCM",
    iv: toArrayBuffer(iv),
    tagLength: 128,
    ...(aad ? { additionalData: toArrayBuffer(aad) } : {}),
  };

  const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
    algorithm,
    key,
    toArrayBuffer(ciphertext)
  );

  return new Uint8Array(decryptedBuffer);
}

export async function encryptJson(
  rawKeyBytes: Uint8Array,
  data: unknown,
  aad?: string
): Promise<{ ciphertextBase64: string; nonce: string }> {
  const encoded = utf8ToBytes(JSON.stringify(data));
  const { ciphertext, nonce } = await encryptBytes(
    rawKeyBytes,
    encoded,
    aad ? utf8ToBytes(aad) : undefined
  );
  return {
    ciphertextBase64: toBase64(ciphertext),
    nonce,
  };
}

export async function decryptJson<T>(
  rawKeyBytes: Uint8Array,
  ciphertextBase64: string,
  nonceBase64: string,
  aad?: string
): Promise<T> {
  const plaintext = await decryptBytes(
    rawKeyBytes,
    fromBase64(ciphertextBase64),
    nonceBase64,
    aad ? utf8ToBytes(aad) : undefined
  );
  return JSON.parse(bytesToUtf8(plaintext)) as T;
}

export async function sha256Bytes(bytes: Uint8Array): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", toArrayBuffer(bytes));
  return new Uint8Array(digest);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return bytesToHex(await sha256Bytes(bytes));
}
