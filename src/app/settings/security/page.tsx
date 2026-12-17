"use client";

import { useCallback, useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import {
  KeyRound,
  Laptop,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import {
  decryptBytes,
  encryptBytes,
  fromBase64,
  generateAesKeyBytes,
  rotateVaultPassphrase,
  toBase64,
} from "@/lib/crypto";
import type { DocumentApiRecord } from "../../documents/page";

interface PasskeyCred {
  id: string;
  friendlyName: string;
  deviceType: string | null;
  backedUp: boolean;
  createdAt: string;
}

interface SessionRecord {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastActiveAt: string;
  isCurrent: boolean;
}

export default function SecuritySettingsPage() {
  const { user, isVaultUnlocked, vaultKey, privateKey, recoveryConfig, refreshSession, unlockWithRawKeys } =
    useVault();
  const { toast } = useToast();

  const [passkeys, setPasskeys] = useState<PasskeyCred[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [passkeyName, setPasskeyName] = useState("My Device Passkey");
  const [registeringPasskey, setRegisteringPasskey] = useState(false);

  const [newPassphrase, setNewPassphrase] = useState("");
  const [rotatingKek, setRotatingKek] = useState(false);
  const [rotatingFullKey, setRotatingFullKey] = useState(false);

  const loadSecurity = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      fetch("/api/auth/passkeys", { cache: "no-store" }),
      fetch("/api/sessions", { cache: "no-store" }),
    ]);
    if (pRes.ok) {
      const pj = await pRes.json();
      setPasskeys(pj.credentials ?? []);
    }
    if (sRes.ok) {
      const sj = await sRes.json();
      setSessions(sj.sessions ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/passkeys", { cache: "no-store" }),
      fetch("/api/sessions", { cache: "no-store" }),
    ])
      .then(async ([pRes, sRes]) => {
        if (!active) return;
        if (pRes.ok) {
          const pj = await pRes.json();
          if (active) setPasskeys(pj.credentials ?? []);
        }
        if (sRes.ok) {
          const sj = await sRes.json();
          if (active) setSessions(sj.sessions ?? []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleRegisterPasskey = async () => {
    setRegisteringPasskey(true);
    try {
      const optRes = await fetch("/api/auth/passkeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "options" }),
      });
      const optData = await optRes.json();
      if (!optRes.ok) {
        toast({ title: "Passkey Error", description: optData.error, type: "error" });
        return;
      }

      const attResp = await startRegistration({ optionsJSON: optData.options });
      const verifyRes = await fetch("/api/auth/passkeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "verify",
          response: attResp,
          friendlyName: passkeyName,
        }),
      });
      if (!verifyRes.ok) {
        const vj = await verifyRes.json();
        toast({ title: "Verification Failed", description: vj.error, type: "error" });
        return;
      }
      toast({ title: "Passkey Registered", type: "success" });
      await loadSecurity();
    } catch (err) {
      toast({
        title: "Passkey Registration Cancelled",
        description: err instanceof Error ? err.message : "WebAuthn unavailable.",
        type: "warning",
      });
    } finally {
      setRegisteringPasskey(false);
    }
  };

  const handleRotatePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVaultUnlocked || !vaultKey) {
      toast({ title: "Unlock Vault First", type: "warning" });
      return;
    }
    setRotatingKek(true);
    try {
      const rotated = await rotateVaultPassphrase(vaultKey, newPassphrase);
      const res = await fetch("/api/vault/rotate-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "KEK_ONLY",
          kdfSalt: rotated.kdfSalt,
          kdfMemoryKiB: rotated.params.memoryKiB,
          kdfIterations: rotated.params.iterations,
          kdfParallelism: rotated.params.parallelism,
          wrappedVaultKey: rotated.wrappedVaultKey,
          wrapNonce: rotated.wrapNonce,
        }),
      });
      if (res.ok) {
        setNewPassphrase("");
        await refreshSession();
        toast({
          title: "Master Vault Passphrase Updated",
          description: "Vault Key re-wrapped with fresh Argon2id salt.",
          type: "success",
        });
      }
    } finally {
      setRotatingKek(false);
    }
  };

  const handleFullVaultKeyRotation = async () => {
    if (!isVaultUnlocked || !vaultKey || !newPassphrase || newPassphrase.length < 8) {
      toast({
        title: "Unlock Vault & Enter New Passphrase (min 8 chars)",
        type: "warning",
      });
      return;
    }
    setRotatingFullKey(true);
    try {
      const newVaultKey = generateAesKeyBytes();
      const docRes = await fetch("/api/documents?scope=personal", { cache: "no-store" });
      const docJson = await docRes.json();
      const personalDocs = (docJson.documents ?? []) as DocumentApiRecord[];

      const rewrappedDocuments = [];
      for (const doc of personalDocs) {
        if (doc.ownerId !== user?.id || doc.familyId) continue;
        const dek = await decryptBytes(vaultKey, fromBase64(doc.wrappedDek), doc.dekNonce);
        const rewrapped = await encryptBytes(newVaultKey, dek);
        rewrappedDocuments.push({
          documentId: doc.id,
          wrappedDek: toBase64(rewrapped.ciphertext),
          dekNonce: rewrapped.nonce,
        });
      }

      const rotatedKek = await rotateVaultPassphrase(newVaultKey, newPassphrase);
      let encryptedPrivateKey: string | undefined;
      let privateKeyNonce: string | undefined;
      if (privateKey) {
        const encPk = await encryptBytes(newVaultKey, privateKey);
        encryptedPrivateKey = toBase64(encPk.ciphertext);
        privateKeyNonce = encPk.nonce;
      }

      const res = await fetch("/api/vault/rotate-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "FULL_VAULT_KEY",
          kdfSalt: rotatedKek.kdfSalt,
          kdfMemoryKiB: rotatedKek.params.memoryKiB,
          kdfIterations: rotatedKek.params.iterations,
          kdfParallelism: rotatedKek.params.parallelism,
          wrappedVaultKey: rotatedKek.wrappedVaultKey,
          wrapNonce: rotatedKek.wrapNonce,
          encryptedPrivateKey,
          privateKeyNonce,
          rewrappedDocuments,
        }),
      });

      if (res.ok) {
        unlockWithRawKeys(newVaultKey, privateKey);
        setNewPassphrase("");
        await refreshSession();
        toast({
          title: "Full Vault Key Rotation Complete",
          description: `Rotated Vault Key & re-wrapped ${rewrappedDocuments.length} document DEK(s) locally.`,
          type: "success",
        });
      }
    } finally {
      setRotatingFullKey(false);
    }
  };

  return (
    <AppShell
      title="Security Settings"
      subtitle="Manage Passkeys (WebAuthn), Argon2id Key Rotation, and active sessions"
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Passkeys */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-sky-600" />
                WebAuthn / Passkeys ({passkeys.length})
              </CardTitle>
              <CardDescription>
                Phishing-resistant passwordless authentication via Touch ID, Windows Hello, or
                hardware keys
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  value={passkeyName}
                  onChange={(e) => setPasskeyName(e.target.value)}
                  placeholder="Passkey device label"
                />
                <Button
                  variant="emerald"
                  onClick={handleRegisterPasskey}
                  disabled={registeringPasskey}
                >
                  {registeringPasskey ? "Waiting..." : "Add Passkey"}
                </Button>
              </div>
              <div className="space-y-2">
                {passkeys.length === 0 ? (
                  <p className="text-xs text-slate-500">No passkeys registered yet.</p>
                ) : (
                  passkeys.map((pk) => (
                    <div
                      key={pk.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold">{pk.friendlyName}</p>
                        <p className="text-slate-500">
                          {pk.deviceType || "Authenticator"} • Added{" "}
                          {new Date(pk.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await fetch(`/api/auth/passkeys?id=${pk.id}`, { method: "DELETE" });
                          await loadSecurity();
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-rose-500" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Key Rotation */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4 text-emerald-600" />
                Zero-Knowledge Key Rotation (v{recoveryConfig?.keyVersion ?? 1})
              </CardTitle>
              <CardDescription>
                Rotate your Master Vault Passphrase (KEK) or mint a fresh 256-bit Vault Key and
                re-wrap every document DEK locally
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRotatePassphrase} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium">
                    New Master Vault Passphrase (min 8 chars)
                  </label>
                  <Input
                    type="password"
                    value={newPassphrase}
                    onChange={(e) => setNewPassphrase(e.target.value)}
                    minLength={8}
                    placeholder="Enter new strong passphrase"
                    required
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="outline" disabled={rotatingKek}>
                    <ShieldCheck className="h-4 w-4" />
                    {rotatingKek ? "Updating..." : "Rotate Passphrase (KEK)"}
                  </Button>
                  <Button
                    type="button"
                    variant="emerald"
                    onClick={handleFullVaultKeyRotation}
                    disabled={rotatingFullKey}
                  >
                    <RefreshCw className="h-4 w-4" />
                    {rotatingFullKey ? "Rotating..." : "Full Vault Key Rotation"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Active Sessions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Laptop className="h-4 w-4 text-slate-600 dark:text-slate-300" />
              Active Sessions ({sessions.length})
            </CardTitle>
            <CardDescription>
              SHA-256 hashed HttpOnly session cookies stored in PostgreSQL
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-slate-100 dark:divide-slate-800">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{s.userAgent || "Browser Session"}</p>
                    {s.isCurrent && (
                      <Badge className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        Current Session
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-slate-500">
                    IP: {s.ipAddress || "Local"} • Last active:{" "}
                    {new Date(s.lastActiveAt).toLocaleString()}
                  </p>
                </div>
                {!s.isCurrent && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await fetch(`/api/sessions?id=${s.id}`, { method: "DELETE" });
                      await loadSecurity();
                    }}
                  >
                    Revoke Session
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
