import Link from "next/link";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Button } from "@/components/ui/button";
import { DEVELOPER_CONFIG } from "@/config/developer";

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <DastavezLogo size="sm" />
          </Link>
          <Link href="/dashboard">
            <Button size="sm" variant="outline">
              Go to Vault
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Terms and Conditions</h1>
        <p className="text-sm text-slate-500">
          Terms of Service for {DEVELOPER_CONFIG.appName}
        </p>

        <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            1. User Key Responsibility
          </h2>
          <p>
            Because Dastavez encrypts your vault with keys derived from your Master Vault
            Passphrase, loss of both your passphrase and your printable Recovery Key will result in
            permanent inability to decrypt stored documents. You are solely responsible for safeguarding
            your passphrase and offline Recovery Key.
          </p>

          <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-white">
            2. Emergency Access & Waiting Periods
          </h2>
          <p>
            Emergency Access waiting periods and approvals are enforced by the application backend
            scheduler. While wrapped keys remain end-to-end sealed for your nominee&apos;s X25519
            public key, timing release relies on the server control plane rather than a
            cryptographic time-lock puzzle.
          </p>

          <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-white">
            3. Security Audit Status
          </h2>
          <p>
            Dastavez employs standard audited cryptographic primitives (Web Crypto AES-256-GCM,
            Argon2id via hash-wasm, Curve25519 via libsodium), but the integrated application itself
            has not undergone an independent third-party security audit.
          </p>

          <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-white">
            4. Developer & Support
          </h2>
          <p>
            {DEVELOPER_CONFIG.developer.creditText} •{" "}
            <a href={DEVELOPER_CONFIG.developer.emailHref} className="text-emerald-600 underline">
              {DEVELOPER_CONFIG.developer.email}
            </a>
          </p>
        </section>
      </main>
      <DeveloperFooter />
    </div>
  );
}
