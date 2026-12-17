"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  decryptBytes,
  decryptDocumentFromStorage,
  decryptDocumentMetadata,
  fromBase64,
  type RecoveryConfigRecord,
  type SensitiveDocumentMetadata,
  unlockVaultWithPassphrase,
  unsealWithKeyPair,
} from "@/lib/crypto";

export interface VaultUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarColor: string | null;
  publicKey: string | null;
  encryptedPrivateKey: string | null;
  privateKeyNonce: string | null;
}

interface VaultContextValue {
  user: VaultUser | null;
  recoveryConfig: RecoveryConfigRecord | null;
  unreadNotifications: number;
  loadingSession: boolean;
  isVaultUnlocked: boolean;
  vaultKey: Uint8Array | null;
  privateKey: Uint8Array | null;
  familyKeys: Record<string, Uint8Array>;
  refreshSession: () => Promise<void>;
  setAuthenticatedState: (params: {
    user: VaultUser;
    recoveryConfig: RecoveryConfigRecord | null;
    vaultKey?: Uint8Array | null;
    privateKey?: Uint8Array | null;
  }) => void;
  unlockVault: (passphrase: string) => Promise<void>;
  unlockWithRawKeys: (vaultKey: Uint8Array, privateKey?: Uint8Array | null) => void;
  lockVault: () => void;
  logout: () => Promise<void>;
  resolveKeyForDocument: (familyId?: string | null) => Promise<Uint8Array | null>;
  decryptDocMeta: (doc: {
    familyId?: string | null;
    wrappedDek: string;
    dekNonce: string;
    metadata?: { encryptedMetadata: string; metaNonce: string } | null;
  }) => Promise<SensitiveDocumentMetadata | null>;
  decryptDocFile: (doc: {
    id: string;
    familyId?: string | null;
    fileNonce: string;
    wrappedDek: string;
    dekNonce: string;
    metadata?: { encryptedMetadata: string; metaNonce: string } | null;
  }) => Promise<{ fileBytes: Uint8Array; metadata: SensitiveDocumentMetadata }>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<VaultUser | null>(null);
  const [recoveryConfig, setRecoveryConfig] = useState<RecoveryConfigRecord | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loadingSession, setLoadingSession] = useState(true);

  // Zero-knowledge keys reside strictly in volatile React memory, never localStorage/cookies.
  const [vaultKey, setVaultKey] = useState<Uint8Array | null>(null);
  const [privateKey, setPrivateKey] = useState<Uint8Array | null>(null);
  const [familyKeys, setFamilyKeys] = useState<Record<string, Uint8Array>>({});

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setRecoveryConfig(null);
        setUnreadNotifications(0);
        return;
      }
      const data = await res.json();
      setUser(data.user ?? null);
      setRecoveryConfig(data.recoveryConfiguration ?? null);
      setUnreadNotifications(data.unreadNotifications ?? 0);
    } catch {
      setUser(null);
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setUser(null);
          setRecoveryConfig(null);
          setUnreadNotifications(0);
          return;
        }
        const data = await res.json();
        if (!active) return;
        setUser(data.user ?? null);
        setRecoveryConfig(data.recoveryConfiguration ?? null);
        setUnreadNotifications(data.unreadNotifications ?? 0);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoadingSession(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadFamilyKeys = useCallback(
    async (vk: Uint8Array, privKey: Uint8Array | null, pubKey: string | null) => {
      try {
        const res = await fetch("/api/families", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const nextMap: Record<string, Uint8Array> = {};

        for (const fam of data.families ?? []) {
          const wvk = fam.wrappedVaultKeys?.[0];
          if (!wvk) continue;
          try {
            if (wvk.nonce) {
              // Wrapped symmetrically with owner's Vault Key
              nextMap[fam.id] = await decryptBytes(vk, fromBase64(wvk.wrappedKey), wvk.nonce);
            } else if (privKey && pubKey) {
              // Sealed asymmetrically with member's X25519 public key
              nextMap[fam.id] = await unsealWithKeyPair(wvk.wrappedKey, pubKey, privKey);
            }
          } catch {
            // Skip undecryptable key
          }
        }
        setFamilyKeys(nextMap);
      } catch {
        // Ignore non-fatal key fetch error
      }
    },
    []
  );

  const setAuthenticatedState = useCallback(
    (params: {
      user: VaultUser;
      recoveryConfig: RecoveryConfigRecord | null;
      vaultKey?: Uint8Array | null;
      privateKey?: Uint8Array | null;
    }) => {
      setUser(params.user);
      setRecoveryConfig(params.recoveryConfig);
      if (params.vaultKey) {
        setVaultKey(params.vaultKey);
        setPrivateKey(params.privateKey ?? null);
        void loadFamilyKeys(params.vaultKey, params.privateKey ?? null, params.user.publicKey);
      }
    },
    [loadFamilyKeys]
  );

  const unlockVault = useCallback(
    async (passphrase: string) => {
      if (!user || !recoveryConfig) {
        throw new Error("Vault configuration not loaded.");
      }
      const { vaultKey: vk, privateKey: pk } = await unlockVaultWithPassphrase(
        passphrase,
        recoveryConfig,
        user.encryptedPrivateKey,
        user.privateKeyNonce
      );
      setVaultKey(vk);
      setPrivateKey(pk);
      await loadFamilyKeys(vk, pk, user.publicKey);
    },
    [user, recoveryConfig, loadFamilyKeys]
  );

  const unlockWithRawKeys = useCallback(
    (vk: Uint8Array, pk?: Uint8Array | null) => {
      setVaultKey(vk);
      if (pk !== undefined) setPrivateKey(pk);
      if (user) {
        void loadFamilyKeys(vk, pk ?? privateKey, user.publicKey);
      }
    },
    [user, privateKey, loadFamilyKeys]
  );

  const lockVault = useCallback(() => {
    setVaultKey(null);
    setPrivateKey(null);
    setFamilyKeys({});
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    lockVault();
    setUser(null);
    setRecoveryConfig(null);
  }, [lockVault]);

  const resolveKeyForDocument = useCallback(
    async (familyId?: string | null): Promise<Uint8Array | null> => {
      if (!vaultKey) return null;
      if (!familyId) return vaultKey;
      if (familyKeys[familyId]) return familyKeys[familyId];
      // Refresh family keys once in case a new family was created/joined
      await loadFamilyKeys(vaultKey, privateKey, user?.publicKey ?? null);
      return familyKeys[familyId] ?? null;
    },
    [vaultKey, familyKeys, loadFamilyKeys, privateKey, user]
  );

  const decryptDocMeta = useCallback(
    async (doc: {
      familyId?: string | null;
      wrappedDek: string;
      dekNonce: string;
      metadata?: { encryptedMetadata: string; metaNonce: string } | null;
    }): Promise<SensitiveDocumentMetadata | null> => {
      if (!doc.metadata?.encryptedMetadata || !doc.metadata?.metaNonce) return null;
      const key = doc.familyId ? familyKeys[doc.familyId] : vaultKey;
      if (!key) return null;
      try {
        const res = await decryptDocumentMetadata(
          key,
          doc.wrappedDek,
          doc.dekNonce,
          doc.metadata.encryptedMetadata,
          doc.metadata.metaNonce
        );
        return res.metadata;
      } catch {
        return null;
      }
    },
    [vaultKey, familyKeys]
  );

  const decryptDocFile = useCallback(
    async (doc: {
      id: string;
      familyId?: string | null;
      fileNonce: string;
      wrappedDek: string;
      dekNonce: string;
      metadata?: { encryptedMetadata: string; metaNonce: string } | null;
    }) => {
      const key = doc.familyId ? familyKeys[doc.familyId] : vaultKey;
      if (!key) {
        throw new Error("Vault is locked. Unlock your vault passphrase first.");
      }
      if (!doc.metadata) {
        throw new Error("Document metadata missing.");
      }
      const res = await fetch(`/api/documents/${doc.id}/blob`);
      if (!res.ok) {
        throw new Error("Failed to download encrypted document payload.");
      }
      const encryptedBytes = new Uint8Array(await res.arrayBuffer());
      return decryptDocumentFromStorage(
        key,
        encryptedBytes,
        doc.fileNonce,
        doc.wrappedDek,
        doc.dekNonce,
        doc.metadata.encryptedMetadata,
        doc.metadata.metaNonce
      );
    },
    [vaultKey, familyKeys]
  );

  return (
    <VaultContext.Provider
      value={{
        user,
        recoveryConfig,
        unreadNotifications,
        loadingSession,
        isVaultUnlocked: Boolean(vaultKey),
        vaultKey,
        privateKey,
        familyKeys,
        refreshSession,
        setAuthenticatedState,
        unlockVault,
        unlockWithRawKeys,
        lockVault,
        logout,
        resolveKeyForDocument,
        decryptDocMeta,
        decryptDocFile,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used inside VaultProvider");
  return ctx;
}
