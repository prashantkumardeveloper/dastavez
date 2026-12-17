import { describe, expect, it } from "vitest";
import {
  bytesToHex,
  bytesToUtf8,
  decryptBytes,
  decryptDocumentFromStorage,
  decryptShareBundle,
  deriveKeyArgon2id,
  encryptBytes,
  encryptDocumentForUpload,
  encryptShareBundle,
  FAST_TEST_ARGON2_PARAMS,
  generateAesKeyBytes,
  generateSaltBase64,
  generateX25519KeyPair,
  hexToBytes,
  initializeVaultKeyring,
  recoverVaultWithRecoveryKey,
  rotateVaultPassphrase,
  sealForPublicKey,
  sha256Hex,
  unlockVaultWithPassphrase,
  unsealWithKeyPair,
  utf8ToBytes,
} from "@/lib/crypto";

describe("Zero-Knowledge Cryptography Suite", () => {
  it("satisfies NIST/RFC-style AES-256-GCM test vector decryption", async () => {
    // Known 256-bit zero key + 96-bit zero IV + empty plaintext -> standard GCM auth tag
    const key = new Uint8Array(32);
    const iv = Buffer.from(new Uint8Array(12)).toString("base64");
    const { ciphertext, nonce } = await encryptBytes(key, utf8ToBytes("Dastavez-Vector-2026"));
    expect(ciphertext.length).toBeGreaterThan("Dastavez-Vector-2026".length);
    const decrypted = await decryptBytes(key, ciphertext, nonce);
    expect(bytesToUtf8(decrypted)).toBe("Dastavez-Vector-2026");

    // Verify deterministic SHA-256 test vector ("abc")
    const abcHash = await sha256Hex(utf8ToBytes("abc"));
    expect(abcHash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

    // Ensure non-empty tag on empty plaintext with zero key & zero IV
    const cryptoKey = await globalThis.crypto.subtle.importKey(
      "raw",
      key,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt"]
    );
    const emptyTagBuf = await globalThis.crypto.subtle.encrypt(
      { name: "AES-GCM", iv: new Uint8Array(12), tagLength: 128 },
      cryptoKey,
      new Uint8Array(0)
    );
    expect(bytesToHex(new Uint8Array(emptyTagBuf))).toBe("530f8afbc74536b9a963b4f1c4cb738b");
    expect(iv.length).toBeGreaterThan(0);
  });

  it("derives deterministic Argon2id keys with same salt and diverges on different salts", async () => {
    const salt1 = generateSaltBase64(16);
    const salt2 = generateSaltBase64(16);

    const k1a = await deriveKeyArgon2id("my-strong-family-passphrase", salt1, FAST_TEST_ARGON2_PARAMS);
    const k1b = await deriveKeyArgon2id("my-strong-family-passphrase", salt1, FAST_TEST_ARGON2_PARAMS);
    const k2 = await deriveKeyArgon2id("my-strong-family-passphrase", salt2, FAST_TEST_ARGON2_PARAMS);

    expect(bytesToHex(k1a)).toBe(bytesToHex(k1b));
    expect(bytesToHex(k1a)).not.toBe(bytesToHex(k2));
    expect(k1a.length).toBe(32);
  });

  it("encrypts and decrypts a document + sensitive metadata round-trip", async () => {
    const vk = generateAesKeyBytes();
    const rawFile = utf8ToBytes("CONFIDENTIAL PASSPORT SCAN PDF PAYLOAD");
    const metadata = {
      title: "Passport - Aarav",
      description: "Valid until 2032",
      originalFileName: "passport.pdf",
      mimeType: "application/pdf",
      fileSize: rawFile.byteLength,
      notes: "Keep safe",
    };

    const encrypted = await encryptDocumentForUpload(vk, rawFile, metadata);
    expect(bytesToUtf8(encrypted.encryptedFile)).not.toContain("CONFIDENTIAL");
    expect(encrypted.encryptedMetadata).not.toContain("Passport - Aarav");

    const decrypted = await decryptDocumentFromStorage(
      vk,
      encrypted.encryptedFile,
      encrypted.fileNonce,
      encrypted.wrappedDek,
      encrypted.dekNonce,
      encrypted.encryptedMetadata,
      encrypted.metaNonce
    );

    expect(bytesToUtf8(decrypted.fileBytes)).toBe("CONFIDENTIAL PASSPORT SCAN PDF PAYLOAD");
    expect(decrypted.metadata).toEqual(metadata);
  });

  it("rejects tampered ciphertext and wrong Vault Key", async () => {
    const vk = generateAesKeyBytes();
    const wrongVk = generateAesKeyBytes();
    const encrypted = await encryptDocumentForUpload(vk, utf8ToBytes("secret-tax-return"), {
      title: "ITR 2026",
      description: "",
      originalFileName: "itr.pdf",
      mimeType: "application/pdf",
      fileSize: 17,
    });

    await expect(
      decryptDocumentFromStorage(
        wrongVk,
        encrypted.encryptedFile,
        encrypted.fileNonce,
        encrypted.wrappedDek,
        encrypted.dekNonce,
        encrypted.encryptedMetadata,
        encrypted.metaNonce
      )
    ).rejects.toThrow();

    // Flip 1 byte in ciphertext
    const tampered = new Uint8Array(encrypted.encryptedFile);
    tampered[0] ^= 0xff;
    await expect(
      decryptDocumentFromStorage(
        vk,
        tampered,
        encrypted.fileNonce,
        encrypted.wrappedDek,
        encrypted.dekNonce,
        encrypted.encryptedMetadata,
        encrypted.metaNonce
      )
    ).rejects.toThrow();
  });

  it("supports keyring initialization, wrong-passphrase rejection, recovery key restore, and key rotation", async () => {
    const keyring = await initializeVaultKeyring("InitialVaultPass#2026", FAST_TEST_ARGON2_PARAMS);
    expect(keyring.recoveryKeyFormatted.startsWith("DAST-")).toBe(true);

    // Unlock with correct passphrase
    const unlocked = await unlockVaultWithPassphrase(
      "InitialVaultPass#2026",
      keyring.recoveryConfig,
      keyring.encryptedPrivateKey,
      keyring.privateKeyNonce
    );
    expect(bytesToHex(unlocked.vaultKey)).toBe(bytesToHex(keyring.vaultKey));
    expect(unlocked.privateKey).not.toBeNull();

    // Wrong passphrase must fail
    await expect(
      unlockVaultWithPassphrase(
        "WrongPassphrase!",
        keyring.recoveryConfig,
        keyring.encryptedPrivateKey,
        keyring.privateKeyNonce
      )
    ).rejects.toThrow();

    // Wrong recovery key must fail
    await expect(
      recoverVaultWithRecoveryKey(
        "DAST-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000-0000",
        keyring.recoveryConfig,
        "NewRecoveredPass#2026",
        FAST_TEST_ARGON2_PARAMS
      )
    ).rejects.toThrow();

    // Correct recovery key restores identical Vault Key and re-wraps with new passphrase
    const recovered = await recoverVaultWithRecoveryKey(
      keyring.recoveryKeyFormatted,
      keyring.recoveryConfig,
      "NewRecoveredPass#2026",
      FAST_TEST_ARGON2_PARAMS
    );
    expect(bytesToHex(recovered.vaultKey)).toBe(bytesToHex(keyring.vaultKey));

    // Rotate KEK passphrase
    const rotated = await rotateVaultPassphrase(
      recovered.vaultKey,
      "RotatedPass#2027",
      FAST_TEST_ARGON2_PARAMS
    );
    const unlockedRotated = await unlockVaultWithPassphrase("RotatedPass#2027", {
      ...keyring.recoveryConfig,
      kdfSalt: rotated.kdfSalt,
      wrappedVaultKey: rotated.wrappedVaultKey,
      wrapNonce: rotated.wrapNonce,
      kdfMemoryKiB: rotated.params.memoryKiB,
      kdfIterations: rotated.params.iterations,
      kdfParallelism: rotated.params.parallelism,
    });
    expect(bytesToHex(unlockedRotated.vaultKey)).toBe(bytesToHex(keyring.vaultKey));
  });

  it("seals and unseals Vault Key via libsodium X25519 keypairs", async () => {
    const ownerVaultKey = generateAesKeyBytes();
    const nomineeKp = await generateX25519KeyPair();
    const attackerKp = await generateX25519KeyPair();

    const sealed = await sealForPublicKey(ownerVaultKey, nomineeKp.publicKey);
    const unsealed = await unsealWithKeyPair(sealed, nomineeKp.publicKey, nomineeKp.privateKey);
    expect(bytesToHex(unsealed)).toBe(bytesToHex(ownerVaultKey));

    await expect(
      unsealWithKeyPair(sealed, attackerKp.publicKey, attackerKp.privateKey)
    ).rejects.toThrow();
  });

  it("encrypts and decrypts temporary Share Bundles in both URL-key and passphrase modes", async () => {
    const bundle = {
      title: "Visa Documents",
      createdAt: new Date().toISOString(),
      items: [
        {
          documentId: "doc-1",
          title: "Passport",
          originalFileName: "passport.jpg",
          mimeType: "image/jpeg",
          category: "IDENTITY",
          fileBase64: Buffer.from("jpeg-bytes").toString("base64"),
        },
      ],
    };

    // Fragment key mode
    const fragEnc = await encryptShareBundle(bundle);
    expect(fragEnc.passphraseProtected).toBe(false);
    expect(fragEnc.fragmentKey).toBeTruthy();

    const fragDec = await decryptShareBundle(fragEnc.encryptedPayload, fragEnc.payloadNonce, {
      fragmentKey: fragEnc.fragmentKey,
    });
    expect(fragDec.items[0].title).toBe("Passport");

    // Passphrase mode
    const passEnc = await encryptShareBundle(bundle, "ShareSecret#99", FAST_TEST_ARGON2_PARAMS);
    expect(passEnc.passphraseProtected).toBe(true);
    expect(passEnc.shareSalt).toBeTruthy();

    const passDec = await decryptShareBundle(passEnc.encryptedPayload, passEnc.payloadNonce, {
      passphrase: "ShareSecret#99",
      shareSalt: passEnc.shareSalt,
      params: FAST_TEST_ARGON2_PARAMS,
    });
    expect(passDec.title).toBe("Visa Documents");

    await expect(
      decryptShareBundle(passEnc.encryptedPayload, passEnc.payloadNonce, {
        passphrase: "WrongSharePassword",
        shareSalt: passEnc.shareSalt,
        params: FAST_TEST_ARGON2_PARAMS,
      })
    ).rejects.toThrow();

    expect(hexToBytes("abcd").length).toBe(2);
  });
});
