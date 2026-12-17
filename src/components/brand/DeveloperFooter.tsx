import Link from "next/link";
import { Mail, Phone, ShieldCheck } from "lucide-react";
import { DEVELOPER_CONFIG } from "@/config/developer";

export function DeveloperFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer className="border-t border-slate-200/80 bg-white/80 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/80">
      <div
        className={`mx-auto flex max-w-7xl flex-col gap-4 px-4 sm:px-6 lg:px-8 ${
          compact ? "py-4" : "py-8"
        }`}
      >
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>{DEVELOPER_CONFIG.developer.creditText}</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {DEVELOPER_CONFIG.appName} — {DEVELOPER_CONFIG.tagline}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
            <a
              href={DEVELOPER_CONFIG.developer.emailHref}
              className="inline-flex items-center gap-1.5 font-medium hover:text-emerald-600 dark:hover:text-emerald-400"
            >
              <Mail className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>{DEVELOPER_CONFIG.developer.email}</span>
            </a>
            <a
              href={DEVELOPER_CONFIG.developer.phoneHref}
              className="inline-flex items-center gap-1.5 font-medium hover:text-emerald-600 dark:hover:text-emerald-400"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{DEVELOPER_CONFIG.developer.phone}</span>
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
          <p>
            Zero-knowledge client-side encryption (AES-256-GCM + Argon2id + X25519). Minimal
            reminder metadata trade-offs are transparently disclosed.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/help" className="hover:text-slate-900 dark:hover:text-slate-200">
              Help & Support
            </Link>
            <Link href="/privacy" className="hover:text-slate-900 dark:hover:text-slate-200">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-slate-900 dark:hover:text-slate-200">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
