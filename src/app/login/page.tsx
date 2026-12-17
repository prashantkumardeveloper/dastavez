"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { ArrowRight, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVault } from "@/components/providers/vault-provider";
import { useToast } from "@/components/providers/toast-provider";
import { unlockVaultWithPassphrase } from "@/lib/crypto";

export default function LoginPage() {
  const router = useRouter();
  const { setAuthenticatedState } = useVault();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [vaultPassphrase, setVaultPassphrase] = useState("");
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed.");
        return;
      }

      let unlockedVk: Uint8Array | null = null;
      let unlockedPk: Uint8Array | null = null;

      if (vaultPassphrase && data.recoveryConfiguration) {
        try {
          const unlocked = await unlockVaultWithPassphrase(
            vaultPassphrase,
            data.recoveryConfiguration,
            data.user.encryptedPrivateKey,
            data.user.privateKeyNonce
          );
          unlockedVk = unlocked.vaultKey;
          unlockedPk = unlocked.privateKey;
        } catch {
          toast({
            title: "Signed in, but Vault Passphrase did not match",
            description: "You can unlock your vault on the dashboard or use your Recovery Key.",
            type: "warning",
          });
        }
      }

      setAuthenticatedState({
        user: data.user,
        recoveryConfig: data.recoveryConfiguration,
        vaultKey: unlockedVk,
        privateKey: unlockedPk,
      });

      toast({
        title: unlockedVk ? "Signed in & Vault Unlocked" : "Signed in successfully",
        type: "success",
      });
      router.push("/dashboard");
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setPasskeyLoading(true);
    setError(null);
    try {
      const optRes = await fetch("/api/auth/passkeys/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "options", email: email || undefined }),
      });
      const optData = await optRes.json();
      if (!optRes.ok) {
        setError(optData.error || "Unable to initiate passkey sign-in.");
        return;
      }

      const assertion = await startAuthentication({ optionsJSON: optData.options });

      const verifyRes = await fetch("/api/auth/passkeys/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "verify", response: assertion }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        setError(verifyData.error || "Passkey verification failed.");
        return;
      }

      setAuthenticatedState({
        user: verifyData.user,
        recoveryConfig: verifyData.recoveryConfiguration,
      });

      toast({
        title: "Signed in with Passkey",
        description: "Unlock your zero-knowledge vault using your Master Passphrase.",
        type: "success",
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Passkey sign-in cancelled or unsupported.");
    } finally {
      setPasskeyLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-vault-grid bg-background">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <DastavezLogo size="lg" showTagline />
          </Link>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Sign in to your Vault
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Access your encrypted family records and expiry reminders.
          </p>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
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
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Account Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                <Lock className="h-3.5 w-3.5" />
                Master Vault Passphrase (Optional now, browser-only)
              </label>
              <Input
                type="password"
                value={vaultPassphrase}
                onChange={(e) => setVaultPassphrase(e.target.value)}
                placeholder="Unlock vault immediately in memory"
              />
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Never transmitted to our server. Used locally via Argon2id.
              </p>
            </div>

            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </p>
            )}

            <Button type="submit" variant="emerald" className="w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-[11px] font-medium uppercase text-slate-400">or</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={handlePasskeyLogin}
            disabled={passkeyLoading}
          >
            <KeyRound className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            {passkeyLoading ? "Waiting for Passkey..." : "Sign in with Passkey (WebAuthn)"}
          </Button>

          <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
            New to Dastavez?{" "}
            <Link href="/register" className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
              Create your Zero-Knowledge Vault
            </Link>
          </p>
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Zero-knowledge keys stay strictly inside your browser memory.
        </p>
      </div>
      <DeveloperFooter compact />
    </div>
  );
}
