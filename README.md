<div align="center">
  <img src="docs/assets/dastavez-banner.svg" alt="Dastavez Zero-Knowledge Family Document Vault Banner" width="100%" />
  <br />
  <br />
  <img src="docs/assets/dastavez-logo.svg" alt="Dastavez Logo" width="76" />
  <h1>Dastavez — Zero-Knowledge Family Document Vault</h1>
  <p><strong>Your Family's Documents. Securely Remembered.</strong></p>

  <p>
    <a href="https://dastavez-taupe.vercel.app" target="_blank" rel="noopener noreferrer">
      <img src="https://img.shields.io/badge/LIVE_DEMO-Visit_Dastavez-10B981?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo on Vercel" />
    </a>
    <a href="https://dastavez-taupe.vercel.app" target="_blank" rel="noopener noreferrer">
      <img src="https://img.shields.io/badge/Vercel-Production_Ready-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Deployed on Vercel" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-16.5-0F172A?style=for-the-badge&logo=nextdotjs" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-5.x-1E3A8A?style=for-the-badge&logo=typescript" alt="TypeScript" />
    <img src="https://img.shields.io/badge/PostgreSQL-Prisma_7-047857?style=for-the-badge&logo=postgresql" alt="PostgreSQL + Prisma" />
    <img src="https://img.shields.io/badge/Crypto-AES--256--GCM_%7C_Argon2id_%7C_X25519-0284C7?style=for-the-badge" alt="Zero Knowledge Crypto" />
    <img src="https://img.shields.io/badge/OCR-Tesseract.js_Browser_Local-4338CA?style=for-the-badge" alt="Browser OCR" />
  </p>
</div>

---

## 🚀 Live Demo

Dastavez is live on Vercel!
Experience the privacy-first family document vault with browser-side zero-knowledge encryption, local OCR, expiry radar, and controlled emergency access.

🌐 **[Visit Dastavez – Live Application](https://dastavez-taupe.vercel.app)** (`https://dastavez-taupe.vercel.app`)

---

## Table of Contents
1. [Problem Statement](#problem-statement)
2. [The Dastavez Solution](#the-dastavez-solution)
3. [Key Features](#key-features)
4. [Application Screenshots](#application-screenshots)
5. [Technology Stack](#technology-stack)
6. [System Architecture](#system-architecture)
7. [Zero-Knowledge Encryption Workflow](#zero-knowledge-encryption-workflow)
8. [Emergency Access State Machine](#emergency-access-state-machine)
9. [Database Architecture](#database-architecture)
10. [Folder Structure](#folder-structure)
11. [Local Setup & Development](#local-setup--development)
12. [Testing & Verification](#testing--verification)
13. [Security, Privacy Model & Limitations](#security-privacy-model--limitations)
14. [Future Scope & Vercel Deployment](#future-scope--vercel-deployment)
15. [Developer & Support](#developer--support)

---

## Problem Statement

Critical family records—passports, insurance policies, property deeds, tax filings, medical histories, and vehicle registrations—are frequently scattered across unencrypted cloud drives, email attachments, and messaging threads. Families routinely face three preventable risks:
1. **Privacy exposure** on conventional cloud storage providers that hold decryption keys or scan uploaded documents.
2. **Missed renewals** leading to lapsed insurance coverage, expired passports, and late-filing penalties.
3. **Inaccessibility during emergencies** when a trusted spouse or nominee urgently needs essential records but cannot access locked personal accounts.

---

## The Dastavez Solution

**Dastavez** combines **browser-side zero-knowledge envelope encryption**, **local Tesseract.js OCR**, **automated idempotent renewal alerts**, **role-based family vaults**, and a **veto-protected emergency continuity workflow** into one unified platform.

Every file binary, document title, description, filename, and private note is encrypted inside the user's browser using **AES-256-GCM** before leaving the device. The backend stores only ciphertext, wrapped keys, and minimal explicitly disclosed reminder metadata.

---

## Key Features

- **Zero-Knowledge Browser Encryption**:
  - Argon2id (`hash-wasm`) key derivation (64 MiB memory, 3 iterations) from the user's Master Vault Passphrase.
  - Unique random 256-bit Document Encryption Key (DEK) and unique 96-bit AES-GCM nonces per document and metadata payload.
  - Printable 256-bit Recovery Key (`DAST-...`) for offline vault restoration.
  - Passphrase (KEK) rotation and Full Vault Key rotation re-wrapping every personal document DEK locally.
- **Browser-Based Local OCR (`Tesseract.js`)**:
  - Extracts text strictly inside browser RAM to suggest document category, title, issue date, and expiry date.
  - Extracted plaintext is **never uploaded** to the backend.
- **Smart Expiry Radar & Idempotent Reminders**:
  - Tracks **90-day**, **30-day**, **7-day**, and **Expired** alerts with live countdowns, an interactive Expiry Calendar, and Renewal Checklists.
  - Deduplicated via PostgreSQL unique constraint (`@@unique([documentId, reminderType])`) so repeat scheduler runs never send duplicate notifications.
- **Family Vaults & RBAC (`Owner`, `Editor`, `Viewer`)**:
  - Dedicated per-family 256-bit AES keys distributed end-to-end via `libsodium-wrappers` X25519 sealed boxes (`crypto_box_seal`).
- **Controlled Emergency Access State Machine**:
  - Full 7-state lifecycle: `PENDING` → `WAITING_PERIOD` → `APPROVED` / `REJECTED` / `VETOED` / `RELEASED` / `EXPIRED`.
  - Configurable waiting period (1–720 hours) with immediate owner notifications and veto power.
- **Temporary Encrypted Sharing & One-Click Document Packs**:
  - Curated packs for **Loan Applications**, **Visa Applications**, **Insurance Claims**, and **Custom** bundles.
  - Share links support Argon2id passphrase protection or URL `#k=` fragment keys (never transmitted to the server), max view limits, expiration, and instant revocation.
- **Passkey-Ready Authentication (`WebAuthn`)**:
  - Password hashing with Argon2id, SHA-256 hashed HttpOnly session cookies, forgot-password flow, active session management, and `@simplewebauthn` passkey registration/sign-in.
- **Encrypted Backup & Portability**:
  - Export/restore full encrypted vault archives (`dastavez-backup-v1`), metadata-only exports, or individual `.enc` blobs.

---

## Application Screenshots

All screenshots below were captured directly from the live Dastavez application running locally against PostgreSQL.

### Landing Page
![Dastavez Landing Page](docs/screenshots/01-landing-hero.png)

### Printable 256-Bit Recovery Key Setup
![Printable Recovery Key](docs/screenshots/02-recovery-key.png)

### Family Vault Dashboard (Light & Dark Themes)
![Dashboard Light Mode](docs/screenshots/03-dashboard.png)
![Dashboard Dark Mode](docs/screenshots/11-dashboard-dark.png)

### My Documents & Upload with Browser Encryption + Local OCR
![My Documents](docs/screenshots/04-my-documents.png)
![Upload & Local OCR](docs/screenshots/05-upload-document.png)

### Expiry Calendar & Family Vault
![Expiry Calendar](docs/screenshots/06-expiry-calendar.png)
![Family Vault](docs/screenshots/07-family-vault.png)

### Emergency Access, Secure Sharing & Backup Recovery
![Emergency Access](docs/screenshots/08-emergency-access.png)
![Secure Sharing](docs/screenshots/09-secure-sharing.png)
![Backup and Recovery](docs/screenshots/10-backup-recovery.png)

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16.5 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, Radix UI |
| **Forms & Validation** | React Hook Form, Zod, `@hookform/resolvers` |
| **Backend & API** | Next.js Route Handlers (REST APIs), Node.js, Prisma ORM 7 (`@prisma/adapter-pg`) |
| **Database** | PostgreSQL (`pg` pool in prod; zero-dependency `@electric-sql/pglite-socket` option for local dev) |
| **Cryptography** | Web Crypto API (AES-256-GCM, HKDF-SHA256), `hash-wasm` (Argon2id), `libsodium-wrappers` (X25519 sealed boxes) |
| **Auth & Passkeys** | Argon2id password hashing, HttpOnly SHA-256 session tokens, `@simplewebauthn/server` & `@simplewebauthn/browser` |
| **Browser OCR** | `tesseract.js` v7 (client-side only) |
| **Object Storage** | `@aws-sdk/client-s3` (Cloudflare R2 / AWS S3 compatible) + local encrypted blob fallback driver |
| **Email & Scheduler** | `nodemailer` (SMTP / dev log fallback) + idempotent cron worker (`src/lib/scheduler/expiry.ts`) |
| **Testing** | Vitest v4 (`unit`, `crypto`, `state-machine`, `validation`, and `PostgreSQL integration` suites) |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Browser["User Browser (Zero-Knowledge Trust Boundary)"]
        UI["Next.js App Router UI"]
        OCR["Tesseract.js Local OCR"]
        CRYPTO["Web Crypto AES-256-GCM + Argon2id + Libsodium X25519"]
        MEM["Volatile Memory Keyring (VK, PrivateKey, FamilyKeys)"]
    end

    subgraph Backend["Next.js REST APIs (Serverless / Node.js)"]
        AUTH["Auth, Sessions & WebAuthn"]
        DOCS["Document & Family RBAC APIs"]
        SCHED["Idempotent Expiry & Emergency Scheduler"]
        AUDIT["Scrubbed Activity Logger"]
    end

    subgraph Persistence["Storage & Notifications"]
        PG[("PostgreSQL (Prisma 7)")]
        S3[("S3 / Cloudflare R2 Ciphertext Blobs")]
        SMTP["SMTP / Email Alerts"]
    end

    UI --> OCR
    UI --> CRYPTO
    MEM --> CRYPTO
    CRYPTO -- "Ciphertext + Wrapped DEK + Minimal Category/Dates" --> DOCS
    UI -- "Auth / Passkeys" --> AUTH
    AUTH --> PG
    DOCS --> PG
    DOCS --> S3
    DOCS --> AUDIT
    AUDIT --> PG
    SCHED --> PG
    SCHED --> SMTP
```

---

## Zero-Knowledge Encryption Workflow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant KDF as Argon2id + HKDF
    participant AES as Web Crypto AES-256-GCM
    participant API as Dastavez API
    participant OBJ as S3 / R2 Blob Store

    Note over U,KDF: Registration / Vault Unlock
    U->>KDF: Master Vault Passphrase + Random Salt
    KDF-->>U: 256-bit KEK (in memory only)
    AES-->>U: Unwrap Master Vault Key (VK) & X25519 Private Key

    Note over U,OBJ: Document Upload
    U->>AES: Generate random 256-bit DEK
    U->>AES: Encrypt File Bytes -> Ciphertext + fileNonce
    U->>AES: Encrypt {title, description, filename, notes} -> encryptedMetadata + metaNonce
    U->>AES: Wrap DEK using VK -> wrappedDek + dekNonce
    U->>API: Upload Ciphertext + Wrapped DEK + {category, expiryDate}
    API->>OBJ: Store raw encrypted ciphertext (.enc)
```

---

## Emergency Access State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING: Nominee initiates request
    PENDING --> WAITING_PERIOD: Configurable wait window starts
    PENDING --> APPROVED: Owner approves immediately
    PENDING --> REJECTED: Owner rejects
    PENDING --> VETOED: Owner vetoes

    WAITING_PERIOD --> APPROVED: Owner approves early
    WAITING_PERIOD --> VETOED: Owner vetoes before waitUntil
    WAITING_PERIOD --> REJECTED: Owner rejects
    WAITING_PERIOD --> RELEASED: Scheduler / Nominee claims after waitUntil
    WAITING_PERIOD --> EXPIRED: Claim window lapses

    APPROVED --> RELEASED: Nominee retrieves & unseals key
    APPROVED --> VETOED: Owner vetoes before claim
    APPROVED --> EXPIRED: Approval window lapses

    REJECTED --> [*]
    VETOED --> [*]
    RELEASED --> [*]
    EXPIRED --> [*]
```

---

## Database Architecture

Defined in [`prisma/schema.prisma`](prisma/schema.prisma) using PostgreSQL:
- **Identity & Security**: `users`, `sessions`, `webauthn_credentials`, `password_reset_tokens`, `recovery_configurations`
- **Family Vaults & Keys**: `families`, `family_members`, `wrapped_vault_keys`
- **Encrypted Documents & Reminders**: `documents`, `document_metadata`, `expiry_reminders`, `notifications`
- **Emergency Access**: `emergency_contacts`, `emergency_requests`
- **Sharing & Audit**: `document_packs`, `share_links`, `activity_logs`

---

## Folder Structure

```text
Dastavez/
├── docs/
│   ├── assets/                   # Project SVG logo & banner
│   └── screenshots/              # Real captured application screenshots
├── prisma/
│   └── schema.prisma             # Complete PostgreSQL schema (17 models)
├── prisma.config.ts              # Prisma 7 datasource & migration config
├── scripts/
│   ├── local-pg.mjs              # Local PGlite PostgreSQL TCP server
│   ├── with-local-pg.mjs         # Runs commands with local PostgreSQL ready
│   └── run-scheduler.ts          # CLI runner for expiry & emergency scheduler
├── src/
│   ├── config/
│   │   └── developer.ts          # Single source of truth for developer branding
│   ├── lib/
│   │   ├── constants/            # 10 document categories & pack templates
│   │   ├── crypto/               # AES-256-GCM, Argon2id, HKDF, X25519, Vault & Share crypto
│   │   ├── emergency/            # Deterministic 7-state Emergency Access state machine
│   │   ├── ocr/                  # Local browser OCR pattern & date extractor
│   │   ├── scheduler/            # Idempotent 90/30/7/Expired reminder scheduler
│   │   ├── server/               # Auth, Argon2id passwords, WebAuthn, S3/local storage, SMTP, Audit
│   │   └── validation/           # Zod schemas
│   ├── components/
│   │   ├── brand/                # DastavezLogo & DeveloperFooter
│   │   ├── layout/               # Responsive AppShell
│   │   ├── providers/            # ThemeProvider, ToastProvider, VaultProvider
│   │   ├── ui/                   # Reusable UI primitives
│   │   └── vault/                # VaultUnlockModal
│   ├── app/                      # 23 App Router pages + REST API routes (/api/*)
│   └── tests/                    # Vitest crypto, state-machine, scheduler, validation, & DB tests
├── .env.example                  # Documented environment template (no secrets)
├── docker-compose.yml            # Optional Docker PostgreSQL 16 setup
└── vercel.json                   # Vercel Cron schedule for /api/cron/reminders
```

---

## Local Setup & Development

### 1. Prerequisites
- Node.js `>= 22.0.0` (tested on Node `v25.2.1`)
- npm `>= 10`
- PostgreSQL 15+ (either Docker via `docker-compose.yml`, a managed Postgres URL, **or** the built-in zero-install local PGlite PostgreSQL server included in `scripts/local-pg.mjs`!)

### 2. Installation & Environment Configuration
```bash
git clone https://github.com/prashantkumardeveloper/dastavez.git
cd dastavez
npm install
cp .env.example .env
```
Edit `.env` with secure `SESSION_SECRET` and `CRON_SECRET` values (or use the defaults for local testing).

### 3. Database Setup & Migrations
**Option A — Built-in Zero-Install Local PostgreSQL (Recommended for quick local start):**
```bash
npx prisma generate
node scripts/with-local-pg.mjs npx prisma db push
```
**Option B — Docker / System PostgreSQL:**
```bash
docker compose up -d
npx prisma generate
npx prisma db push
```

### 4. Run Locally
With the built-in local PostgreSQL server:
```bash
npm run dev:local
```
Or with an external/Docker PostgreSQL instance already running:
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

To run the background expiry & emergency scheduler manually from CLI:
```bash
npm run scheduler:run
```

---

## Testing & Verification

```bash
# TypeScript strict check
npm run typecheck

# ESLint check
npm run lint

# Run all Vitest unit, crypto, state-machine, OCR & PostgreSQL integration tests
node scripts/with-local-pg.mjs npx vitest run

# Production build verification
npm run build
```

---

## Security, Privacy Model & Limitations

1. **Zero-Knowledge Content**: Document binaries, titles, descriptions, original filenames, notes, and OCR extracted text are encrypted in the browser with AES-256-GCM before upload. Raw Master Passphrases, DEKs, and plaintext X25519 private keys are never sent to or stored on the backend.
2. **Transparent Metadata Trade-Off**: To run server-side 90/30/7-day expiry reminders and category analytics while the user's vault is locked, `category`, optional `issueDate`, optional `expiryDate`, and `renewalStatus` are stored in plaintext. We explicitly disclose this trade-off and do not claim complete metadata zero-knowledge.
3. **Emergency Access Time-Lock Limitation**: Waiting periods (`waitingPeriodHours`) and auto-release transitions are enforced by the backend scheduler and database timestamps—not a cryptographic time-lock puzzle. Users must trust the backend server not to release wrapped keys prematurely.
4. **Key Loss Scenario**: If a user forgets their Master Vault Passphrase AND loses their printable 256-bit Recovery Key, encrypted documents cannot be recovered by the developer or server.
5. **Audit Status**: This project includes automated cryptographic, state-machine, RBAC, and integration tests, **but has not undergone an independent third-party security audit**. Do not treat it as independently audited without a formal security review.

---

## Future Scope & Vercel Deployment

### Future Scope
- Hardware security key (YubiKey PRF) vault key wrapping alongside WebAuthn login.
- Client-side PDF.js canvas rendering for multi-page PDF OCR in browser.
- Encrypted push notifications via Web Push / Service Workers.

### Production Deployment Requirements (Vercel)
Dastavez is structured with zero hardcoded `localhost` production URLs or local path assumptions. When deploying to Vercel in the future:
- **Database**: Provision a managed PostgreSQL database (Neon, Supabase, or Vercel Postgres) and set `DATABASE_URL`.
- **Object Storage**: Set `STORAGE_DRIVER="s3"` with Cloudflare R2 or AWS S3 credentials (`S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`), because Vercel serverless functions have an ephemeral filesystem.
- **Email & Cron**: Configure `SMTP_*` environment variables and `CRON_SECRET` for `vercel.json` cron execution (`/api/cron/reminders`), plus `NEXT_PUBLIC_APP_URL` and `WEBAUTHN_RP_ID`.

---

## Developer & Support

**Designed & Developed by Prashant Kumar**
- **Email**: [developer.prashant.kumar@gmail.com](mailto:developer.prashant.kumar@gmail.com)
- **Mobile**: [+91 8102985206](tel:+918102985206)
