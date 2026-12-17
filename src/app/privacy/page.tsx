import Link from "next/link";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Button } from "@/components/ui/button";
import { DEVELOPER_CONFIG } from "@/config/developer";

export default function PrivacyPolicyPage() {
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
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Privacy Policy</h1>
        <p className="text-sm text-slate-500">
          Transparent Data & Zero-Knowledge Boundary Policy for {DEVELOPER_CONFIG.appName}
        </p>

        <section className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            1. Zero-Knowledge Encrypted Content
          </h2>
          <p>
            All document binary files, document titles, descriptions, filenames, notes, and OCR
            text are encrypted inside your web browser using AES-256-GCM before upload. Neither the
            server nor object storage providers receive your Master Vault Passphrase, plaintext DEKs,
            or unencrypted X25519 private keys.
          </p>

          <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-white">
            2. Minimal Plaintext Metadata Disclosure
          </h2>
          <p>
            To deliver automated 90-day, 30-day, 7-day, and expired alerts as well as category
            statistics, Dastavez stores minimal non-document metadata in plaintext: account email,
            document category, optional issue/expiry dates, renewal status, and audit action names.
            We explicitly disclose this trade-off and do not claim metadata-level zero-knowledge for
            these fields.
          </p>

          <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-white">
            3. Browser-Based OCR Privacy
          </h2>
          <p>
            Optical Character Recognition via Tesseract.js executes locally in your browser. Raw
            extracted document text is never sent to or logged by backend APIs.
          </p>

          <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-white">
            4. Contact
          </h2>
          <p>
            Privacy inquiries may be directed to {DEVELOPER_CONFIG.developer.name} at{" "}
            <a href={DEVELOPER_CONFIG.developer.emailHref} className="text-emerald-600 underline">
              {DEVELOPER_CONFIG.developer.email}
            </a>{" "}
            or{" "}
            <a href={DEVELOPER_CONFIG.developer.phoneHref} className="text-emerald-600 underline">
              {DEVELOPER_CONFIG.developer.phone}
            </a>
            .
          </p>
        </section>
      </main>
      <DeveloperFooter />
    </div>
  );
}
