import Link from "next/link";
import { BookOpen, KeyRound, Mail, Phone, ShieldCheck, ShieldAlert } from "lucide-react";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DEVELOPER_CONFIG } from "@/config/developer";

export default function HelpPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <DastavezLogo size="sm" showTagline />
          </Link>
          <div className="flex gap-2">
            <Link href="/dashboard">
              <Button size="sm" variant="outline">
                Open Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Help & Support</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Documentation, cryptographic model overview, and direct developer support for{" "}
            {DEVELOPER_CONFIG.appName}.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                Developer Contact & Support
              </CardTitle>
              <CardDescription>{DEVELOPER_CONFIG.developer.creditText}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-slate-600 dark:text-slate-300">
                <strong>Developer:</strong> {DEVELOPER_CONFIG.developer.name} (
                {DEVELOPER_CONFIG.developer.role})
              </p>
              <div className="flex flex-col gap-2">
                <a
                  href={DEVELOPER_CONFIG.developer.emailHref}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 font-medium hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                >
                  <Mail className="h-4 w-4 text-sky-600" />
                  {DEVELOPER_CONFIG.developer.email}
                </a>
                <a
                  href={DEVELOPER_CONFIG.developer.phoneHref}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 font-medium hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                >
                  <Phone className="h-4 w-4 text-emerald-600" />
                  {DEVELOPER_CONFIG.developer.phone}
                </a>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-sky-600" />
                Key Loss & Recovery Guide
              </CardTitle>
              <CardDescription>What to do if you lose your Master Vault Passphrase</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <p>
                1. Sign in with your account email/password (or Passkey), or reset your account
                login password via Forgot Password.
              </p>
              <p>
                2. Open{" "}
                <Link href="/backup-recovery" className="font-semibold text-emerald-600 underline">
                  Backup & Recovery
                </Link>{" "}
                and enter your 256-bit printable Recovery Key (`DAST-...`).
              </p>
              <p>
                3. Your browser locally unwraps your Vault Key and lets you set a new Master Vault
                Passphrase.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-slate-700 dark:text-slate-300" />
              Security Model & Limitations
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300 md:grid-cols-2">
            <div className="space-y-2">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Zero-Knowledge Guarantees
              </h4>
              <p>
                • Files are encrypted in the browser with AES-256-GCM and a fresh 96-bit nonce per
                payload.
              </p>
              <p>
                • Keys are derived via Argon2id (`hash-wasm`) and never transmitted in plaintext.
              </p>
              <p>
                • Browser OCR (Tesseract.js) runs locally; extracted text never hits our APIs.
              </p>
            </div>
            <div className="space-y-2">
              <h4 className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                Known Limitations & Trade-Offs
              </h4>
              <p>
                • Document categories and optional issue/expiry dates are stored in plaintext to
                power automated server-side reminders.
              </p>
              <p>
                • Emergency Access waiting periods are enforced by the backend scheduler, requiring
                trust in the server clock rather than a cryptographic time-lock.
              </p>
              <p>
                • This codebase has automated unit/integration tests, but has not undergone an
                external third-party security audit.
              </p>
            </div>
          </CardContent>
        </Card>
      </main>

      <DeveloperFooter />
    </div>
  );
}
