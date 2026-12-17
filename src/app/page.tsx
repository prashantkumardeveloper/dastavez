"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  FileKey2,
  FileScan,
  FolderLock,
  KeyRound,
  Lock,
  Mail,
  Moon,
  PackageCheck,
  Phone,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react";
import { DastavezLogo } from "@/components/brand/DastavezLogo";
import { DeveloperFooter } from "@/components/brand/DeveloperFooter";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/providers/theme-provider";
import { DEVELOPER_CONFIG } from "@/config/developer";

const FAQ_ITEMS = [
  {
    q: "Does Dastavez ever see my document files or Master Vault Passphrase?",
    a: "No. Your browser derives an encryption key from your Master Vault Passphrase using Argon2id, generates a unique 256-bit AES-GCM key per document, and encrypts both the file binary and document title/notes before any upload begins. The backend receives only ciphertext.",
  },
  {
    q: "What metadata is visible to the server, and why?",
    a: "To power automated 90/30/7-day expiry reminders and category filtering without needing your passphrase, Dastavez stores only the document category (e.g., Identity, Insurance) and optional issue/expiry dates in plaintext. Document titles, descriptions, filenames, OCR text, and file contents remain encrypted. We disclose this trade-off transparently.",
  },
  {
    q: "What happens if I forget my Master Vault Passphrase?",
    a: "Because Dastavez cannot reset your Master Passphrase, you receive a printable 256-bit Recovery Key during vault setup. You can use that Recovery Key on the Backup & Recovery page to unwrap your Vault Key locally and set a new passphrase.",
  },
  {
    q: "How does Emergency Access protect against unauthorized access?",
    a: "You seal your Vault Key locally using your trusted nominee's libsodium X25519 public key. When a nominee requests access, a configurable waiting period (e.g., 72 hours) starts and you receive immediate alerts to approve, reject, or veto. Note: waiting-period timing is enforced by the backend scheduler rather than a cryptographic time-lock.",
  },
  {
    q: "Is the browser OCR text uploaded to any server?",
    a: "Never. Tesseract.js runs locally inside your browser to extract text and suggest categories and issue/expiry dates. Only the final confirmed category and dates are saved—raw OCR text stays inside browser memory.",
  },
];

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/">
            <DastavezLogo size="md" showTagline />
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
            <a href="#why-dastavez" className="hover:text-slate-950 dark:hover:text-white">
              Why Dastavez
            </a>
            <a href="#security" className="hover:text-slate-950 dark:hover:text-white">
              Zero-Knowledge
            </a>
            <a href="#emergency-access" className="hover:text-slate-950 dark:hover:text-white">
              Emergency Access
            </a>
            <a href="#faq" className="hover:text-slate-950 dark:hover:text-white">
              FAQ
            </a>
            <a href="#contact" className="hover:text-slate-950 dark:hover:text-white">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/register">
              <Button variant="emerald" size="sm">
                Create Vault
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-vault-grid border-b border-slate-200/70 dark:border-slate-800/80">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              Browser-Encrypted AES-256-GCM + Argon2id + X25519
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:leading-[1.1]">
              {DEVELOPER_CONFIG.tagline}
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              {DEVELOPER_CONFIG.appName} is a privacy-first family document vault. Encrypt passports,
              deeds, medical records, and policies inside your browser before upload—while receiving
              smart 90/30/7-day expiry alerts and safeguarding trusted family emergency access.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link href="/register">
                <Button size="lg" variant="emerald">
                  Create Free Family Vault
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login">
                <Button size="lg" variant="outline">
                  Unlock Existing Vault
                </Button>
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-6 dark:border-slate-800">
              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-white">256-bit</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Per-document AES-GCM</p>
              </div>
              <div>
                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">Local OCR</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tesseract in browser</p>
              </div>
              <div>
                <p className="text-xl font-bold text-sky-600 dark:text-sky-400">Zero Keys</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Never stored in plaintext</p>
              </div>
            </div>
          </motion.div>

          {/* Hero Visual Architecture Illustration */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="relative rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 dark:bg-emerald-500/15">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Client-Side Encryption Pipeline
                    </p>
                    <p className="text-[11px] text-slate-500">Zero plaintext leaves your device</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  VERIFIED LOCAL
                </span>
              </div>

              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center gap-3">
                    <FileScan className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        1. Browser OCR + DEK Generation
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Extracts expiry dates locally & mints 256-bit DEK
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">Tesseract.js</span>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                  <div className="flex items-center gap-3">
                    <FileKey2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        2. AES-256-GCM Ciphertext & Wrapped DEK
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Unique 96-bit nonce + Argon2id wrapped Vault Key
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                    GCM-TAG-128
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <div className="flex items-center gap-3">
                    <BellRing className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        3. Smart Renewal & Emergency Continuity
                      </p>
                      <p className="text-[11px] text-slate-500">
                        90/30/7-day reminders + X25519 nominee release workflow
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                    X25519 SEAL
                  </span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-slate-900 p-4 text-white dark:bg-slate-950">
                <div>
                  <p className="text-[11px] text-slate-400">Upcoming Renewal Tracked</p>
                  <p className="mt-0.5 text-sm font-semibold">Passport • 28 days left</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-slate-400">Emergency Nominee</p>
                  <p className="mt-0.5 text-sm font-semibold text-emerald-400">
                    72h Veto Window Active
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Why Dastavez */}
      <section id="why-dastavez" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Why Dastavez?
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Cloud drives store files. Families need memory, privacy, and continuity.
          </h2>
          <p className="mt-3 text-slate-600 dark:text-slate-300">
            Critical family records—passports, insurance policies, property deeds, tax filings—often
            sit scattered across email attachments and unencrypted folders until an emergency or
            missed renewal hits.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: FolderLock,
              title: "True Client-Side Privacy",
              desc: "Files, document titles, descriptions, and notes are encrypted with AES-256-GCM inside your browser before transmission.",
            },
            {
              icon: CalendarCheck2,
              title: "Proactive Expiry Radar",
              desc: "Automated 90-day, 30-day, 7-day, and expired alerts with renewal checklists and an interactive expiry calendar.",
            },
            {
              icon: Users,
              title: "Role-Based Family Vaults",
              desc: "Share dedicated family spaces with Owner, Editor, and Viewer roles using libsodium X25519 sealed keys.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 dark:bg-emerald-500/15">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works & Zero Knowledge Security */}
      <section
        id="security"
        className="border-y border-slate-200/80 bg-slate-50/70 py-20 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Zero-Knowledge Architecture
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                How Dastavez protects every byte
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Built on audited Web Crypto API, Argon2id (`hash-wasm`), and Curve25519
                (`libsodium-wrappers`). No custom cryptographic primitives—only standard envelope
                encryption.
              </p>

              <div className="mt-6 space-y-4">
                {[
                  {
                    step: "01",
                    title: "Argon2id Master Key Derivation",
                    text: "Your Master Vault Passphrase never leaves the browser. It derives a 256-bit KEK using Argon2id with a unique per-user salt.",
                  },
                  {
                    step: "02",
                    title: "Unique Per-Document DEK + Nonce",
                    text: "Each document receives a fresh 256-bit DEK and unique 96-bit AES-GCM nonces for file bytes and sensitive metadata.",
                  },
                  {
                    step: "03",
                    title: "Printable 256-Bit Recovery Key",
                    text: "Recover vault access locally if your passphrase is lost, or perform passphrase and full vault key rotation anytime.",
                  },
                ].map((s) => (
                  <div
                    key={s.step}
                    className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {s.step}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {s.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {s.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  Transparent Privacy Trade-Off Disclosure
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Dastavez never claims complete metadata zero-knowledge while server-side expiry
                  reminders are enabled. Here is the exact boundary:
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Encrypted (Server Blind)
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> File contents & blobs
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Document titles & notes
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Original filenames & OCR text
                      </li>
                      <li className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Vault Keys, DEKs & Private Keys
                      </li>
                    </ul>
                  </div>
                  <div className="rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3.5">
                    <p className="text-xs font-bold text-sky-700 dark:text-sky-300">
                      Minimal Plaintext (For Reminders)
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <li>• Document category (e.g., Passport/Insurance)</li>
                      <li>• Optional issue & expiry dates</li>
                      <li>• Renewal status & reminder timestamps</li>
                      <li>• Non-sensitive audit action codes</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <FileScan className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                  <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                    Browser-Based OCR
                  </h4>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Tesseract.js detects document category and issue/expiry dates locally—zero raw
                    text sent to backend.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <KeyRound className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                    Passkeys & WebAuthn
                  </h4>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Register hardware keys or platform biometrics for fast, phishing-resistant
                    session authentication.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Emergency Access & Secure Sharing */}
      <section id="emergency-access" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex items-center gap-2 rounded-full bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              Controlled Emergency Continuity
            </div>
            <h3 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
              Family Emergency Access Workflow
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Designate a trusted nominee and seal your Vault Key with their X25519 public key.
              If an emergency occurs, they submit a request and enter a configurable waiting period
              where you can approve, reject, or veto at any time.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {["Pending", "Waiting Period", "Approved", "Vetoed", "Rejected", "Released", "Expired"].map(
                (state) => (
                  <span
                    key={state}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {state}
                  </span>
                )
              )}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Share2 className="h-3.5 w-3.5" />
              Encrypted Sharing & Document Packs
            </div>
            <h3 className="mt-4 text-2xl font-bold text-slate-900 dark:text-white">
              One-Click Loan & Visa Document Packs
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Assemble curated packs for home loans, visas, or insurance claims. Re-encrypt bundles
              in your browser with a dedicated Share Key or passphrase, set expiration & view caps,
              and revoke anytime.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-3 text-center">
              {[
                { icon: PackageCheck, label: "Loan Pack" },
                { icon: CalendarCheck2, label: "Visa Pack" },
                { icon: ShieldCheck, label: "Claim Pack" },
              ].map((p) => {
                const Icon = p.icon;
                return (
                  <div
                    key={p.label}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <Icon className="mx-auto h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    <p className="mt-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {p.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section
        id="faq"
        className="border-t border-slate-200/80 bg-slate-50/70 py-20 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Frequently Asked Questions
            </p>
            <h2 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
              Security, Privacy & Vault Operations
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Contact & Support + Developer Credits */}
      <section id="contact" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-slate-900 p-8 text-white shadow-xl dark:border dark:border-slate-800 dark:bg-slate-950 sm:p-12">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Contact & Support
              </p>
              <h2 className="mt-2 text-2xl font-bold sm:text-3xl">
                {DEVELOPER_CONFIG.developer.creditText}
              </h2>
              <p className="mt-3 text-sm text-slate-300">
                Have security feedback, integration questions, or family vault support needs? Reach
                out directly to the developer.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:items-end">
              <a
                href={DEVELOPER_CONFIG.developer.emailHref}
                className="inline-flex items-center gap-2.5 rounded-xl bg-white/10 px-4 py-3 text-sm font-medium text-white hover:bg-white/15"
              >
                <Mail className="h-4 w-4 text-sky-400" />
                {DEVELOPER_CONFIG.developer.email}
              </a>
              <a
                href={DEVELOPER_CONFIG.developer.phoneHref}
                className="inline-flex items-center gap-2.5 rounded-xl bg-white/10 px-4 py-3 text-sm font-medium text-white hover:bg-white/15"
              >
                <Phone className="h-4 w-4 text-emerald-400" />
                {DEVELOPER_CONFIG.developer.phone}
              </a>
            </div>
          </div>
        </div>
      </section>

      <DeveloperFooter />
    </div>
  );
}
