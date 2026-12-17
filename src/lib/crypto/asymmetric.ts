import sodium from "libsodium-wrappers";
import { fromBase64, toBase64 } from "./encoding";

async function getSodium() {
  await sodium.ready;
  return sodium;
}

export interface X25519KeyPair {
  publicKey: string; // Base64 32-byte Curve25519 public key
  privateKey: Uint8Array; // Raw 32-byte Curve25519 secret key
}

export async function generateX25519KeyPair(): Promise<X25519KeyPair> {
  const s = await getSodium();
  const kp = s.crypto_box_keypair();
  return {
    publicKey: toBase64(kp.publicKey),
    privateKey: new Uint8Array(kp.privateKey),
  };
}

/**
 * Anonymous public-key sealed box encryption (libsodium X25519 + XSalsa20-Poly1305 / Blake2b).
 * Used for wrapping Vault Keys for Emergency Nominees and Family Members.
 */
export async function sealForPublicKey(
  plaintextBytes: Uint8Array,
  recipientPublicKeyBase64: string
): Promise<string> {
  const s = await getSodium();
  const recipientPub = fromBase64(recipientPublicKeyBase64);
  if (recipientPub.length !== s.crypto_box_PUBLICKEYBYTES) {
    throw new Error("Invalid X25519 recipient public key.");
  }
  const sealed = s.crypto_box_seal(plaintextBytes, recipientPub);
  return toBase64(sealed);
}

/**
 * Opens a libsodium sealed box using the recipient's X25519 keypair.
 */
export async function unsealWithKeyPair(
  sealedBase64: string,
  recipientPublicKeyBase64: string,
  recipientPrivateKey: Uint8Array
): Promise<Uint8Array> {
  const s = await getSodium();
  const sealed = fromBase64(sealedBase64);
  const pub = fromBase64(recipientPublicKeyBase64);
  if (recipientPrivateKey.length !== s.crypto_box_SECRETKEYBYTES) {
    throw new Error("Invalid X25519 private key length.");
  }
  const opened = s.crypto_box_seal_open(sealed, pub, recipientPrivateKey);
  return new Uint8Array(opened);
}
