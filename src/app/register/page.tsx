"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Copy, Download, KeyRound, Lock, Printer, ShieldCheck } from "lucide-react";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { initializeVaultKeyring } from "@/lib/crypto";

export default function RegisterPage() {
  const router = useRouter();
  const { setAuthenticatedState } = useVault();
  const { toast } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [vaultPassphrase, setVaultPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [recoverySheet, setRecoverySheet] = useState<{
    recoveryKey: string;
    fingerprint: string;
    email: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmedSaved, setConfirmedSaved] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (vaultPassphrase.length < 8) {
      setError("Master Vault Passphrase must be at least 8 characters.");
      return;
    }
    if (vaultPassphrase !== confirmPassphrase) {
      setError("Master Vault Passphrases do not match.");
      return;
    }

    setLoading(true);
    try {
      // Zero-knowledge browser-side keyring generation (Argon2id + AES-256-GCM + X25519)
      const keyring = await initializeVaultKeyring(vaultPassphrase);

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          password,
          publicKey: keyring.publicKey,
          encryptedPrivateKey: keyring.encryptedPrivateKey,
          privateKeyNonce: keyring.privateKeyNonce,
          recoveryConfig: keyring.recoveryConfig,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }

      setAuthenticatedState({
        user: data.user,
        recoveryConfig: data.recoveryConfiguration,
        vaultKey: keyring.vaultKey,
        privateKey: keyring.privateKey,
      });

      setRecoverySheet({
        recoveryKey: keyring.recoveryKeyFormatted,
        fingerprint: keyring.recoveryKeyFingerprint,
        email: data.user.email,
      });

      toast({
        title: "Zero-Knowledge Vault Created",
        description: "Save your printable Recovery Key before entering your dashboard.",
        type: "success",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initialize cryptographic keyring.");
    } finally {
      setLoading(false);
    }
  };

  const downloadRecoveryFile = () => {
    if (!recoverySheet) return;
    const text = [
      "DASTAVEZ – EMERGENCY RECOVERY KEY SHEET",
      "======================================",
      `Account Email: ${recoverySheet.email}`,
      `Key Fingerprint: ${recoverySheet.fingerprint}`,
      `Generated At: ${new Date().toISOString()}`,
      "",
      "RECOVERY KEY (KEEP OFFLINE & PRIVATE):",
      recoverySheet.recoveryKey,
      "",
      "Notice: Dastavez cannot reset your Master Vault Passphrase.",
      "Store this sheet in a physical safe or secure offline medium.",
    ].join("\n");

    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dastavez-recovery-key-${recoverySheet.fingerprint}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-screen flex-col bg-vault-grid bg-background">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-10">
        <div className="mb-6 flex justify-center">
          <Link href="/">
            <DastavezLogo size="lg" showTagline />
          </Link>
        </div>

        {recoverySheet ? (
          <div className="rounded-3xl border border-emerald-500/30 bg-white p-7 shadow-xl dark:border-emerald-500/30 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <KeyRound className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                  Save Your Printable Recovery Key
                </h1>
                <p className="text-xs text-slate-500">
                  Fingerprint: <span className="font-mono">{recoverySheet.fingerprint}</span>
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Because Dastavez never stores your Master Vault Passphrase, this Recovery Key is the
              <strong> only way</strong> to restore your encrypted documents if you forget your
              passphrase. It will not be shown again.
            </p>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
              <p className="break-all font-mono text-sm font-bold tracking-wide text-slate-900 dark:text-emerald-300">
                {recoverySheet.recoveryKey}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(recoverySheet.recoveryKey);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy Key"}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={downloadRecoveryFile}>
                <Download className="h-3.5 w-3.5" />
                Download .TXT
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" />
                Print Sheet
              </Button>
            </div>

            <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
              <input
                type="checkbox"
                checked={confirmedSaved}
                onChange={(e) => setConfirmedSaved(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span className="text-slate-700 dark:text-slate-300">
                I have safely stored or printed my Recovery Key and understand Dastavez cannot
                recover lost passphrases.
              </span>
            </label>

            <Button
              variant="emerald"
              className="mt-5 w-full"
              disabled={!confirmedSaved}
              onClick={() => router.push("/dashboard")}
            >
              Continue to Dashboard
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Create your Family Document Vault
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your browser generates an AES-256-GCM Vault Key & X25519 keypair locally.
            </p>

            <form onSubmit={handleRegister} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full Name
                  </label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Mobile (Optional)
                  </label>
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Account Login Password (min 8 chars)
                </label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Used for account authentication"
                  minLength={8}
                  required
                />
              </div>

              <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <Lock className="h-3.5 w-3.5" />
                  Zero-Knowledge Master Vault Passphrase
                </div>
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                  Derives your encryption key locally using Argon2id (64 MiB). Never sent to the
                  server.
                </p>
                <Input
                  type="password"
                  value={vaultPassphrase}
                  onChange={(e) => setVaultPassphrase(e.target.value)}
                  placeholder="Strong Master Vault Passphrase (min 8 chars)"
                  minLength={8}
                  required
                />
                <Input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Confirm Master Vault Passphrase"
                  minLength={8}
                  required
                />
              </div>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                  {error}
                </p>
              )}

              <Button type="submit" variant="emerald" className="w-full" disabled={loading}>
                <ShieldCheck className="h-4 w-4" />
                {loading ? "Generating Argon2id Keys..." : "Generate Keys & Create Vault"}
              </Button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
              Already have a vault?{" "}
              <Link href="/login" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
                Sign in here
              </Link>
            </p>
          </div>
        )}
      </div>
      <DeveloperFooter compact />
    </div>
  );
}
