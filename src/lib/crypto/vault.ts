import {
  decryptBytes,
  decryptJson,
  encryptBytes,
  encryptJson,
  generateAesKeyBytes,
  sha256Hex,
} from "./aes";
import { generateX25519KeyPair } from "./asymmetric";
import { fromBase64, fromBase64Url, toBase64, toBase64Url } from "./encoding";
import {
  type Argon2Params,
  DEFAULT_ARGON2_PARAMS,
  deriveKeyArgon2id,
  deriveRecoveryKek,
  generateRecoveryKey,
  generateSaltBase64,
} from "./kdf";

export interface SensitiveDocumentMetadata {
  title: string;
  description: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  notes?: string;
  tags?: string[];
  ocrSummary?: string;
}

export interface RecoveryConfigRecord {
  kdfAlgorithm: string;
  kdfSalt: string;
  kdfMemoryKiB: number;
  kdfIterations: number;
  kdfParallelism: number;
  wrappedVaultKey: string;
  wrapNonce: string;
  recoveryWrappedVaultKey?: string | null;
  recoveryWrapNonce?: string | null;
  recoveryKeyFingerprint?: string | null;
  keyVersion: number;
  rotatedAt?: string | null;
  recoveryVerifiedAt?: string | null;
}

export interface InitializedVaultKeyring {
  vaultKey: Uint8Array;
  privateKey: Uint8Array;
  publicKey: string;
  encryptedPrivateKey: string;
  privateKeyNonce: string;
  recoveryKeyFormatted: string;
  recoveryKeyFingerprint: string;
  recoveryConfig: Omit<RecoveryConfigRecord, "keyVersion"> & { keyVersion: number };
}

/**
 * Generates a fresh zero-knowledge vault keyring in the browser:
 * 1. Random 256-bit Vault Key (VK)
 * 2. Argon2id Key Encryption Key (KEK) from user's Master Vault Passphrase
 * 3. Printable 256-bit Recovery Key (RK)
 * 4. Libsodium X25519 keypair for Family Vault & Emergency Access key wrapping
 */
export async function initializeVaultKeyring(
  passphrase: string,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS
): Promise<InitializedVaultKeyring> {
  const vaultKey = generateAesKeyBytes();
  const kdfSalt = generateSaltBase64(16);
  const kek = await deriveKeyArgon2id(passphrase, kdfSalt, params);

  const wrappedByPass = await encryptBytes(kek, vaultKey);
  const recovery = await generateRecoveryKey();
  const { kek: recoveryKek, fingerprint } = await deriveRecoveryKek(recovery.formatted);
  const wrappedByRecovery = await encryptBytes(recoveryKek, vaultKey);

  const x25519 = await generateX25519KeyPair();
  const encryptedPriv = await encryptBytes(vaultKey, x25519.privateKey);

  return {
    vaultKey,
    privateKey: x25519.privateKey,
    publicKey: x25519.publicKey,
    encryptedPrivateKey: toBase64(encryptedPriv.ciphertext),
    privateKeyNonce: encryptedPriv.nonce,
    recoveryKeyFormatted: recovery.formatted,
    recoveryKeyFingerprint: fingerprint,
    recoveryConfig: {
      kdfAlgorithm: "ARGON2ID",
      kdfSalt,
      kdfMemoryKiB: params.memoryKiB,
      kdfIterations: params.iterations,
      kdfParallelism: params.parallelism,
      wrappedVaultKey: toBase64(wrappedByPass.ciphertext),
      wrapNonce: wrappedByPass.nonce,
      recoveryWrappedVaultKey: toBase64(wrappedByRecovery.ciphertext),
      recoveryWrapNonce: wrappedByRecovery.nonce,
      recoveryKeyFingerprint: fingerprint,
      keyVersion: 1,
    },
  };
}

/**
 * Unlocks the user's Vault Key (and optional X25519 private key) locally in browser memory.
 */
export async function unlockVaultWithPassphrase(
  passphrase: string,
  config: RecoveryConfigRecord,
  encryptedPrivateKey?: string | null,
  privateKeyNonce?: string | null
): Promise<{ vaultKey: Uint8Array; privateKey: Uint8Array | null }> {
  const kek = await deriveKeyArgon2id(passphrase, config.kdfSalt, {
    memoryKiB: config.kdfMemoryKiB,
    iterations: config.kdfIterations,
    parallelism: config.kdfParallelism,
    hashLength: 32,
  });

  const vaultKey = await decryptBytes(
    kek,
    fromBase64(config.wrappedVaultKey),
    config.wrapNonce
  );

  let privateKey: Uint8Array | null = null;
  if (encryptedPrivateKey && privateKeyNonce) {
    privateKey = await decryptBytes(vaultKey, fromBase64(encryptedPrivateKey), privateKeyNonce);
  }

  return { vaultKey, privateKey };
}

/**
 * Recovers the Vault Key using the printable Recovery Key and re-wraps it with a new Master Passphrase.
 */
export async function recoverVaultWithRecoveryKey(
  recoveryKeyFormatted: string,
  config: RecoveryConfigRecord,
  newPassphrase: string,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS
): Promise<{
  vaultKey: Uint8Array;
  newKdfSalt: string;
  newWrappedVaultKey: string;
  newWrapNonce: string;
  params: Argon2Params;
}> {
  if (!config.recoveryWrappedVaultKey || !config.recoveryWrapNonce) {
    throw new Error("Recovery key backup is not configured for this vault.");
  }

  const { kek: recoveryKek, fingerprint } = await deriveRecoveryKek(recoveryKeyFormatted);
  if (config.recoveryKeyFingerprint && fingerprint !== config.recoveryKeyFingerprint) {
    throw new Error("Recovery key fingerprint does not match.");
  }

  const vaultKey = await decryptBytes(
    recoveryKek,
    fromBase64(config.recoveryWrappedVaultKey),
    config.recoveryWrapNonce
  );

  const newKdfSalt = generateSaltBase64(16);
  const newKek = await deriveKeyArgon2id(newPassphrase, newKdfSalt, params);
  const rewrapped = await encryptBytes(newKek, vaultKey);

  return {
    vaultKey,
    newKdfSalt,
    newWrappedVaultKey: toBase64(rewrapped.ciphertext),
    newWrapNonce: rewrapped.nonce,
    params,
  };
}

/**
 * Re-wraps an existing Vault Key with a new passphrase (KEK rotation) without re-encrypting every document.
 */
export async function rotateVaultPassphrase(
  vaultKey: Uint8Array,
  newPassphrase: string,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS
): Promise<{
  kdfSalt: string;
  wrappedVaultKey: string;
  wrapNonce: string;
  params: Argon2Params;
}> {
  const kdfSalt = generateSaltBase64(16);
  const newKek = await deriveKeyArgon2id(newPassphrase, kdfSalt, params);
  const rewrapped = await encryptBytes(newKek, vaultKey);
  return {
    kdfSalt,
    wrappedVaultKey: toBase64(rewrapped.ciphertext),
    wrapNonce: rewrapped.nonce,
    params,
  };
}

/**
 * Envelope-encrypts a document file + its sensitive metadata in the browser before upload.
 */
export async function encryptDocumentForUpload(
  vaultKey: Uint8Array,
  fileBytes: Uint8Array,
  metadata: SensitiveDocumentMetadata
): Promise<{
  encryptedFile: Uint8Array;
  fileNonce: string;
  wrappedDek: string;
  dekNonce: string;
  encryptedMetadata: string;
  metaNonce: string;
  checksumSha256: string;
}> {
  const dek = generateAesKeyBytes();
  const { ciphertext: encryptedFile, nonce: fileNonce } = await encryptBytes(dek, fileBytes);
  const { ciphertextBase64: encryptedMetadata, nonce: metaNonce } = await encryptJson(dek, metadata);

  const wrapped = await encryptBytes(vaultKey, dek);
  const checksumSha256 = await sha256Hex(encryptedFile);

  return {
    encryptedFile,
    fileNonce,
    wrappedDek: toBase64(wrapped.ciphertext),
    dekNonce: wrapped.nonce,
    encryptedMetadata,
    metaNonce,
    checksumSha256,
  };
}

/**
 * Unwraps a document's DEK using the unlocked Vault Key and decrypts metadata.
 */
export async function decryptDocumentMetadata(
  vaultKey: Uint8Array,
  wrappedDek: string,
  dekNonce: string,
  encryptedMetadata: string,
  metaNonce: string
): Promise<{ dek: Uint8Array; metadata: SensitiveDocumentMetadata }> {
  const dek = await decryptBytes(vaultKey, fromBase64(wrappedDek), dekNonce);
  const metadata = await decryptJson<SensitiveDocumentMetadata>(dek, encryptedMetadata, metaNonce);
  return { dek, metadata };
}

/**
 * Decrypts both metadata and file binary bytes completely in browser memory.
 */
export async function decryptDocumentFromStorage(
  vaultKey: Uint8Array,
  encryptedFile: Uint8Array,
  fileNonce: string,
  wrappedDek: string,
  dekNonce: string,
  encryptedMetadata: string,
  metaNonce: string
): Promise<{ fileBytes: Uint8Array; metadata: SensitiveDocumentMetadata }> {
  const { dek, metadata } = await decryptDocumentMetadata(
    vaultKey,
    wrappedDek,
    dekNonce,
    encryptedMetadata,
    metaNonce
  );
  const fileBytes = await decryptBytes(dek, encryptedFile, fileNonce);
  return { fileBytes, metadata };
}

export interface SharedDocumentPayloadItem {
  documentId: string;
  title: string;
  originalFileName: string;
  mimeType: string;
  category: string;
  fileBase64: string;
}

export interface SharedBundlePayload {
  title: string;
  createdAt: string;
  items: SharedDocumentPayloadItem[];
}

/**
 * Encrypts a bundle of documents for zero-knowledge temporary sharing.
 * - If passphrase is provided: Share Key is derived from passphrase + shareSalt via Argon2id.
 * - Otherwise: random 256-bit Share Key is returned as base64url to place in URL `#k=` fragment.
 */
export async function encryptShareBundle(
  bundle: SharedBundlePayload,
  passphrase?: string,
  params: Argon2Params = DEFAULT_ARGON2_PARAMS
): Promise<{
  encryptedPayload: Uint8Array;
  payloadNonce: string;
  passphraseProtected: boolean;
  shareSalt: string | null;
  fragmentKey: string | null;
}> {
  let shareKey: Uint8Array;
  let shareSalt: string | null = null;
  let fragmentKey: string | null = null;

  if (passphrase && passphrase.trim().length > 0) {
    shareSalt = generateSaltBase64(16);
    shareKey = await deriveKeyArgon2id(passphrase, shareSalt, params);
  } else {
    shareKey = generateAesKeyBytes();
    fragmentKey = toBase64Url(shareKey);
  }

  const encoded = new TextEncoder().encode(JSON.stringify(bundle));
  const { ciphertext, nonce } = await encryptBytes(shareKey, encoded);

  return {
    encryptedPayload: ciphertext,
    payloadNonce: nonce,
    passphraseProtected: Boolean(passphrase && passphrase.trim().length > 0),
    shareSalt,
    fragmentKey,
  };
}

export async function decryptShareBundle(
  encryptedPayload: Uint8Array,
  payloadNonce: string,
  options: {
    fragmentKey?: string | null;
    passphrase?: string | null;
    shareSalt?: string | null;
    params?: Argon2Params;
  }
): Promise<SharedBundlePayload> {
  let shareKey: Uint8Array;

  if (options.passphrase && options.shareSalt) {
    shareKey = await deriveKeyArgon2id(
      options.passphrase,
      options.shareSalt,
      options.params ?? DEFAULT_ARGON2_PARAMS
    );
  } else if (options.fragmentKey) {
    shareKey = fromBase64Url(options.fragmentKey);
  } else {
    throw new Error("A decryption key or passphrase is required to unlock this shared bundle.");
  }

  const plaintext = await decryptBytes(shareKey, encryptedPayload, payloadNonce);
  return JSON.parse(new TextDecoder().decode(plaintext)) as SharedBundlePayload;
}
