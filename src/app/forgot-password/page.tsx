"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, Mail, ShieldAlert } from "lucide-react";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/providers/toast-provider";

function ForgotPasswordInner() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token") ?? "";
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState("");
  const [devTokenNotice, setDevTokenNotice] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to request reset.");
        return;
      }
      if (data.devResetToken) {
        setDevTokenNotice(data.devResetToken);
        setToken(data.devResetToken);
      }
      toast({ title: "Reset Instructions Dispatched", description: data.message, type: "info" });
    } catch {
      setError("Network error requesting password reset.");
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Reset failed.");
        return;
      }
      setDone(true);
      toast({ title: "Account Password Updated", type: "success" });
    } catch {
      setError("Network error resetting password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xl dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">
        {token ? "Set a New Account Password" : "Reset Account Login Password"}
      </h1>

      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <div className="flex items-start gap-2">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Resetting your login password does <strong>not</strong> reset your zero-knowledge Vault
            Master Passphrase. If you lost your Vault Passphrase, use your printable Recovery Key on
            the Backup & Recovery page after signing in.
          </span>
        </div>
      </div>

      {done ? (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-emerald-700 dark:text-emerald-300">
            Your account login password has been updated.
          </p>
          <Link href="/login">
            <Button variant="emerald" className="w-full">
              Return to Sign In
            </Button>
          </Link>
        </div>
      ) : token ? (
        <form onSubmit={handleCompleteReset} className="mt-5 space-y-4">
          {devTokenNotice && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
              Local dev email mode: Reset token pre-filled automatically.
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-xs font-medium">Reset Token</label>
            <Input value={token} onChange={(e) => setToken(e.target.value)} required />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium">New Account Password</label>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>
          {error && <p className="text-xs text-rose-600">{error}</p>}
          <Button type="submit" variant="emerald" className="w-full" disabled={loading}>
            <KeyRound className="h-4 w-4" />
            {loading ? "Updating..." : "Update Account Password"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleRequestReset} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium">Account Email Address</label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
          {error && <p className="text-xs text-rose-600">{error}</p>}
          <Button type="submit" variant="emerald" className="w-full" disabled={loading}>
            <Mail className="h-4 w-4" />
            {loading ? "Sending..." : "Send Password Reset Link"}
          </Button>
        </form>
      )}

      <div className="mt-5 text-center">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col bg-vault-grid bg-background">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <div className="mb-8 flex justify-center">
          <Link href="/">
            <DastavezLogo size="lg" showTagline />
          </Link>
        </div>
        <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />}>
          <ForgotPasswordInner />
        </Suspense>
      </div>
      <DeveloperFooter compact />
    </div>
  );
}
