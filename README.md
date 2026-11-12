# LifeLink — National Blood Donation & Emergency Coordination Platform

> **Connecting voluntary blood donors, emergency requesters, blood-camp organizers, and `4,615` licensed blood banks across India** — combining a searchable national facility directory, daily-synchronized stock intelligence, role-protected coordination workflows, verifiable public donor pledges, an installable Progressive Web App (PWA), and **Karishma**, a multi-provider RAG + tool-calling AI assistant.

---

## Table of Contents

1. [Overview & Two-Tier Coordination Model](#overview--two-tier-coordination-model)
2. [Features](#features)
   - [Blood Bank Directory & National Stock Search](#blood-bank-directory--national-stock-search)
   - [Role-Based Workflows & Dashboards](#role-based-workflows--dashboards)
   - [Blood Donation Camps & Verification](#blood-donation-camps--verification)
   - [Public Blood Pledges & Verifiable Certificates](#public-blood-pledges--verifiable-certificates)
   - [Karishma AI Assistant (`karishma-gateway`)](#karishma-ai-assistant-karishma-gateway)
   - [Progressive Web App (PWA)](#progressive-web-app-pwa)
3. [System Architecture](#system-architecture)
4. [Security Model & Row-Level Security](#security-model--row-level-security)
5. [Database Schema & Migrations](#database-schema--migrations)
6. [Daily National Blood Stock Pipeline](#daily-national-blood-stock-pipeline)
7. [Tech Stack](#tech-stack)
8. [Application Routes](#application-routes)
9. [Project Structure](#project-structure)
10. [Local Setup & Environment Configuration](#local-setup--environment-configuration)
11. [Testing & Verification](#testing--verification)
12. [Documentation Index](#documentation-index)
13. [Operational Boundaries & Project Context](#operational-boundaries--project-context)

---

## Overview & Two-Tier Coordination Model

During medical emergencies in India, families frequently struggle with fragmented facility directories, outdated contact numbers, and uncoordinated outreach. LifeLink solves this through a structured **two-tier escalation model**:

1. **Tier 1 — Directory & Stock Lookup First:** Users immediately search `4,615` verified blood banks across Indian states and districts (`/directory`), inspect component capabilities (`Whole Blood`, `PRBC`, `Platelets`, `FFP`, `Cryoprecipitate`), and check daily-synchronized unit availability without needing an account.
2. **Tier 2 — Structured Donor Escalation:** When nearby licensed facilities cannot fulfill an urgent requirement, authenticated requesters submit structured blood requests (`/dashboard/requester`) that match compatible, eligible voluntary donors (respecting 90-day donation cooldowns and reliability scores) while keeping personal contact details protected until a donor explicitly accepts.

---

## Features

### Blood Bank Directory & National Stock Search
- **Nationwide Coverage:** `4,615` blood-bank facilities served from `public/data/blood_banks.json` with interactive state-level visualization (`d3-geo` India map on the homepage) and multi-filter directory search (`/directory`).
- **Filtering & Discovery:** Filter by state, city, district, facility category (Government, Charitable/Voluntary, Private), component capability, and keyword search.
- **Mapped Daily Stock:** Displays daily-synchronized inventory counts mapped deterministically from external National Blood Registry feeds into PostgreSQL (`blood_stock_import_staging` joined via `stock_bank_mapping`).

### Role-Based Workflows & Dashboards
- **Donor (`/dashboard/donor`):**
  - Toggle active donor availability and view medical eligibility cooldowns (90-day interval enforcement after completed donations).
  - Receive compatible blood request match notifications, accept or decline matches atomically, view donation history, and track reliability score (`src/utils/reliability.js`).
- **Requester (`/dashboard/requester`):**
  - Inspect nearby facility stock before escalating to donors.
  - Create emergency blood requisitions specifying blood group, required units, urgency, and facility context.
  - View matched donor contact details only *after* donor acceptance, and record final donation outcomes (`fulfilled` / `no_show`).
- **Camp Organizer (`/dashboard/organizer`):**
  - Create and submit blood donation drives with event timing, venue address, target units, and coordinator contact details.
  - Monitor live attendee registrations and mark attendance statuses.
- **Super Admin (`/dashboard/super-admin`):**
  - Inspect platform metrics and facility coverage.
  - Vet and approve (`verified = true`) or cancel submitted blood donation camps before they appear publicly.

### Blood Donation Camps & Verification
- **Public Camp Calendar (`/blood-camps`):** Lists verified, upcoming drives (`verified = true`) filterable by state, city, and keyword.
- **One-Click Registration:** Logged-in donors and requesters can register directly (`camp_registrations`), turning the card state to **Registered** and surfacing upcoming reminders.
- **Moderation Pipeline:** Newly created camps start unverified (`verified = false`, `status = 'upcoming'`) until approved by a `super_admin`.

### Public Blood Pledges & Verifiable Certificates
- **Multi-Step Pledge Flow (`/pledge`):** Zod + React Hook Form validation capturing donor commitment details without requiring account signup.
- **Atomic Serial & Email Dispatch:** Calling `create_pledge` assigns a unique certificate number using `pledge_certificate_number_seq` and triggers `send-pledge-certificate`, which atomically claims a one-time delivery token (`claim_email_token`) and dispatches emails via the Resend API using idempotency keys.
- **Shareable Public Verification (`/pledge/certificate/:certificateNumber`):** Public route rendering the pledger's certificate card and serial verification badge.

### Karishma AI Assistant (`karishma-gateway`)
Karishma is embedded globally via `KarishmaFloatingButton` and `KarishmaOrbOverlay` (with an animated WebGL/CSS particle orb in `KarishmaOrb.jsx` / `morph-orb.css`, structured Markdown rendering via `KarishmaMarkdownRenderer.jsx`, and a standalone page option in `src/pages/ChatPage.jsx`):
- **Multi-Provider Resilience:** Routes requests through **Gemini → Groq → OpenRouter** (`adapters/index.ts`), backed by distributed cooldown tracking in PostgreSQL (`ai_provider_cooldowns`, `lib/cooldown.ts`) so quota or upstream outages trigger automatic provider failover.
- **Grounded Text RAG:** Retrieves semantic chunks (`768`-dimension `gemini-embedding-001` vectors generated by `scripts/ingest-rag-knowledge.mjs`) from `ai_sources` and `ai_knowledge_chunks` built from [`docs/LifeLink_Project_Knowledge_Dossier.md`](docs/LifeLink_Project_Knowledge_Dossier.md).
- **Live Database Tools & Provenance:** Executes validated read-only database/directory/camp lookups (`lib/tools.ts`), checks provenance receipts, enforces strict route allow-listing (`lib/routes.ts`), and blocks ungrounded stock fabrication.
- **Clinical Guardrails:** Refuses to prescribe medical dosages or authorize transfusions, explicitly distinguishes red-cell vs. plasma compatibility rules, states daily stock refresh limitations, and directs users to verify availability with blood banks by phone.

### Progressive Web App (PWA)
- **Installable Standalone App:** Configured in [`public/manifest.json`](public/manifest.json) (`LifeLink - Emergency Blood Donation Network`, `display: "standalone"`, `#C8102E` theme color), [`public/sw.js`](public/sw.js), [`src/registerServiceWorker.js`](src/registerServiceWorker.js), and [`src/hooks/usePwaInstall.js`](src/hooks/usePwaInstall.js).
- **Icon Assets:** Standard (`192x192`, `512x512`), maskable icons, Apple touch icons, and favicons generated via `scripts/generate-pwa-icons.cjs` and checked with `scripts/test-pwa.cjs`.

---

## System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                         Client (React 18 + PWA)                         │
│   Vite · React Router v6 · Tailwind CSS · AuthContext · Karishma UI     │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ HTTPS + Supabase JWT
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       Supabase Cloud Infrastructure                     │
│                                                                         │
│  ┌─────────────────────────────┐    ┌────────────────────────────────┐  │
│  │  PostgreSQL + Auth + RLS    │    │    Deno Edge Functions         │  │
│  │  • Triggers & Column Guards │◄───│  • karishma-gateway (verifyJWT)│  │
│  │  • SECURITY DEFINER RPCs    │    │    (Gemini / Groq / OpenRouter)│  │
│  │  • Text RAG (768-dim chunks)│    │  • send-pledge-certificate     │  │
│  └──────────────▲──────────────┘    │    (Resend + Token Fencing)    │  │
│                 │                   └────────────────────────────────┘  │
└─────────────────┼───────────────────────────────────────────────────────┘
                  │ Atomic Staging Buffer & Promotion RPC
┌─────────────────┴───────────────────────────────────────────────────────┐
│                Daily National Stock Connector (GitHub Actions)          │
│  03:30 AM IST Cron -> scrape_national_stock.py -> validate_stock.py     │
│                    -> import_staging.py        -> verify_staging.py     │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Security Model & Row-Level Security

LifeLink treats the frontend as untrusted UI state and enforces **all security boundaries inside PostgreSQL and server-side Edge Functions**:

- **Zero-Trust RLS:** Row-Level Security is enabled across user, donor, request, match, camp, pledge, stock, and RAG tables (`35` SQL migrations under `supabase/migrations/`).
- **Privilege-Escalation Prevention:** Database triggers block clients from mutating protected columns (`users.role`, reliability metrics, cooldown timestamps) during signup or profile updates (`202609150001`–`0004`, `fix_users_role_self_escalation.sql`, `fix_donor_profile_protected_fields.sql`). Self-registration permits only `donor` and `requester`.
- **Contact Privacy Isolation:** Requester and donor personal phone numbers remain masked until a donor explicitly accepts an active match (`fix_requester_donor_visibility.sql`).
- **Concurrency & Idempotency Locks:**
  - `respond_to_match` uses transactional row locking (`20261103_respond_to_match_concurrency.sql`) to prevent race conditions when multiple donors respond.
  - `mark_donation_outcome` enforces requester ownership and prevents duplicate completion credits (`fix_donation_outcome_authorization.sql`, `fix_donation_outcome_unique_constraint.sql`).
  - Pledge email delivery uses a server-side token claim state (`claim_email_token` / `fail_email_delivery`) paired with Resend `Idempotency-Key` headers.
- **Secret Isolation:** Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist in client bundles; `SUPABASE_SERVICE_ROLE_KEY`, LLM keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`), and Resend keys remain strictly server-side.

---

## Database Schema & Migrations

LifeLink ships `35` migration files in [`supabase/migrations/`](supabase/migrations/) (including two marked `DRAFT_01_certificate_privacy.sql` and `DRAFT_02_pledge_security_FINAL.sql` kept for reference). Core entities cover:

| Domain | Tables | Highlights |
|---|---|---|
| **Identity & Donors** | `users`, `donor_profiles` | RBAC (`donor`, `requester`, `organizer`, `super_admin`), protected columns, cooldown & reliability fields |
| **Matching & Ledger** | `requests`, `matches`, `donations` | Emergency blood requests, match status state machines, audit-logged outcomes |
| **Blood Camps** | `blood_camps`, `camp_registrations` | Organizer ownership, admin approval gate (`verified`), registration & attendance tracking |
| **Directory & Stock** | `blood_banks`, `blood_stock_import_staging`, `blood_stock_staging_buffer`, `stock_bank_mapping` | Licensed facilities, validated staging buffer, atomic promotion RPC, SHA-256 `bank_<hex16>` mapping |
| **Public Pledges** | `pledges` *(+ certificate lookup logs)* | Sequence-backed certificate numbers (`pledge_certificate_number_seq`), token-fenced email delivery |
| **Karishma AI & RAG** | `ai_sources`, `ai_knowledge_chunks`, `ai_provider_cooldowns` | Chunked semantic knowledge store (`768`-dim embeddings) and multi-instance LLM provider cooldown state |

---

## Daily National Blood Stock Pipeline

Automated by [`.github/workflows/daily-stock-refresh.yml`](.github/workflows/daily-stock-refresh.yml) (`0 22 * * *` UTC → **03:30 AM IST daily**) and orchestrated by [`scripts/run_connector.py`](scripts/run_connector.py):

1. **Scrape (`scripts/scrape_national_stock.py`):** Queries upstream MoHFW National Blood Registry feeds across all Indian states/UTs (`37` jurisdiction mappings covering all `36` states/UTs) and outputs standardized 14-column records with deterministic `bank_<hex16>` SHA-256 IDs.
2. **Production Safety Guard (`scripts/validate_stock.py`):** Aborts *before* touching live data unless the CSV passes strict thresholds (`>= 30` states/UTs, `>= 3,000` unique banks, `>= 75,000` rows, `<= 20%` row drop vs. live staging, valid canonical blood groups & non-negative integer counts).
3. **Shadow Buffer & Atomic Promotion (`scripts/import_staging.py`):** Loads rows into `blood_stock_staging_buffer`, runs database schema/floor assertions, and executes `promote_staging_buffer()` atomically inside PostgreSQL so partial failures never corrupt production views.
4. **Post-Import Verification (`scripts/verify_staging.py`):** Verifies row counts, sampled `bank_id` presence across large per-bank row counts, and records structured run reports (`reports/latest_run.json` + GitHub Actions Step Summary).

Supports manual `workflow_dispatch` inputs (`dry_run`, single-state targeting, emergency validation override) and generates `30`-day workflow artifact bundles. Full details are documented in [`docs/NATIONAL_STOCK_CONNECTOR.md`](docs/NATIONAL_STOCK_CONNECTOR.md).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React `18.3.1`, Vite `5.3.4`, React Router DOM `6.26.0` |
| **Styling & UI** | Tailwind CSS `3.4.6`, PostCSS `8.4.39`, Autoprefixer `10.4.19`, custom editorial theme & CSS particle orb |
| **Forms & Validation** | React Hook Form `7.52.0`, `@hookform/resolvers` `3.9.0`, Zod `3.23.8` |
| **Data Visualization** | `d3-geo` `3.1.1` (India state vector map) |
| **Backend & Edge** | `@supabase/supabase-js` `2.45.0`, Supabase PostgreSQL, Supabase Auth, Deno Edge Functions |
| **AI Providers & RAG** | Gemini (`gemini-embedding-001` + chat), Groq fallback, OpenRouter fallback |
| **Transactional Email** | Resend REST API (`send-pledge-certificate`) |
| **ETL & Automation** | Python `3.11` (`run_connector.py` pipeline), Node `.mjs`/`.cjs` utilities, GitHub Actions |
| **Testing** | Vitest `1.6.0`, Playwright `1.63.0`, Node Postgres (`pg` `8.23.1`), Python `unittest`, Deno test |

---

## Application Routes

Configured in [`src/App.jsx`](src/App.jsx):

| Path | Access | Page / Behavior |
|---|---|---|
| `/` | Public | `HomePage` — hero metrics, India network map, compatibility guide, FAQ |
| `/directory` | Public | `BloodBankDirectoryPage` — searchable `4,615`-facility directory & stock viewer |
| `/blood-camps` | Public | `BloodCampsPage` — verified upcoming drives & self-registration |
| `/pledge` | Public | `PledgePage` — multi-step donor commitment & certificate issuance |
| `/pledge/certificate/:certificateNumber` | Public | `CertificatePage` — shareable public certificate verification |
| `/login` | Public | `LoginPage` — email/password authentication |
| `/register` | Public | `RegisterPage` — self-registration (`donor` or `requester`) |
| `/privacy`, `/terms` | Public | `PrivacyPage`, `TermsPage` — platform legal & data privacy policies |
| `/style-guide` | Public | `StyleGuide` — UI design-system token & component reference |
| `/dashboard/donor` | `donor` | `DonorDashboardPage` — availability, 90-day cooldown, match actions, history |
| `/dashboard/requester` | `requester` | `RequesterDashboardPage` — stock check, emergency requests, match outcomes |
| `/dashboard/organizer` | Authenticated | `OrganizerDashboardPage` — camp creation, attendee rosters, attendance |
| `/dashboard/super-admin` | `super_admin` | `SuperAdminDashboardPage` — platform oversight & camp approval queue |
| `*` | — | Redirects to `/` |

*(The global **Karishma** assistant mounts across routes via `KarishmaFloatingButton`; standalone `src/pages/ChatPage.jsx` is also included in source.)*

---

## Project Structure

```text
lifelink-app/
├── .github/workflows/
│   └── daily-stock-refresh.yml           # Scheduled 03:30 AM IST daily stock refresh workflow
├── data/raw/                             # Cleaned National Blood Registry raw source CSVs
├── docs/
│   ├── ai-chatbot/                       # Karishma AI architecture & design specifications
│   ├── snapshots/                        # Historical schema & audit snapshots
│   ├── LifeLink_Project_Knowledge_Dossier.md   # Grounded knowledge corpus for Karishma RAG
│   ├── NATIONAL_STOCK_CONNECTOR.md       # Production connector architecture & runbook
│   ├── SNAPSHOT_blood_stock_import_staging_2026-09-27.md
│   └── SNAPSHOT_stock_bank_mapping_2026-10-01.md
├── public/
│   ├── data/blood_banks.json             # 4,615 static blood bank facility records
│   ├── icons/                            # PWA icons (192/512 standard & maskable, favicons)
│   ├── manifest.json                     # PWA Web App Manifest
│   └── sw.js                             # Service Worker
├── scripts/
│   ├── seed/                             # Database seed helpers
│   ├── build-blood-banks-json.py         # Builds normalized public/data/blood_banks.json
│   ├── enrich_blood_banks.py             # Enriches legacy dataset attributes
│   ├── geocode_blood_banks.py            # Parses city/pincode & coordinates from addresses
│   ├── merge_missing_states.py           # Merges missing state CSV extracts
│   ├── scrape_national_stock.py          # Fetches National Blood Registry availability feeds
│   ├── validate_stock.py                 # Safety guard checking coverage, counts & schema
│   ├── import_staging.py                 # Shadow buffer loader & atomic PostgreSQL promoter
│   ├── verify_staging.py                 # Post-import verification checks
│   ├── run_connector.py                  # End-to-end daily connector orchestrator
│   ├── ingest-rag-knowledge.mjs          # Chunks Dossier & embeds 768-dim RAG vectors
│   ├── generate-pwa-icons.cjs            # PWA icon generator
│   └── test-pwa.cjs                      # PWA asset & manifest checker
├── src/
│   ├── components/
│   │   ├── auth/                         # ProtectedRoute, Donor/Requester registration forms
│   │   ├── common/                       # Navbar, Modal, Card, Input, Select, ThemeToggle, etc.
│   │   ├── homepage/                     # Hero, HeroMetricsCarousel, NetworkSection, FAQSection, etc.
│   │   ├── karishma/                     # KarishmaFloatingButton, KarishmaOrbOverlay, KarishmaOrb, MarkdownRenderer
│   │   └── pledge/                       # PledgeForm, PledgeFormMultiStep, CertificatePage
│   ├── context/                          # AuthContext, ThemeContext, ToastContext
│   ├── data/indiaStatesGeo.js            # Geo vector dataset for India SVG map
│   ├── hooks/usePwaInstall.js            # Interactive beforeinstallprompt PWA hook
│   ├── lib/supabaseClient.js             # Supabase JS client configuration
│   ├── pages/                            # Public pages & role dashboards under pages/dashboard/
│   ├── utils/                            # ageCalculator, bloodGroups, cities, indianStatesDistricts, reliability
│   ├── App.jsx                           # Router, providers, and global utilities
│   ├── index.css                         # Tailwind CSS setup & editorial theme variables
│   ├── main.jsx                          # App bootstrap & service worker registration
│   └── registerServiceWorker.js
├── supabase/
│   ├── config.toml                       # Supabase project ref & Edge Function JWT config
│   ├── local_fixtures/                   # Local fixture SQL datasets
│   ├── migrations/                       # 35 PostgreSQL schema, RLS, RPC & RAG migrations
│   └── functions/
│       ├── karishma-gateway/             # Deno AI gateway (adapters, orchestrator, tools, cooldown, tests)
│       └── send-pledge-certificate/      # Deno certificate email Edge Function + unit tests
├── tests/
│   ├── e2e/                              # Playwright end-to-end specs
│   ├── karishma-advanced/                # Multi-turn evaluation runners, retrieval logs & reports
│   ├── security/                         # PostgreSQL RLS remediation integration tests
│   ├── test_api_connector.py             # National stock scraper unit tests
│   ├── test_import_staging.py            # Staging buffer & importer unit tests
│   ├── test_safety_guard.py              # Validation threshold guard unit tests
│   └── test_verify_staging_fix.py        # Post-import verifier regression suite
├── CLAUDE.md                             # Concise engineering map for AI/code assistants
├── DESIGN_BASELINE.md                    # Visual & editorial UI design baseline
├── index.html
├── package.json
├── tailwind.config.js
└── vite.config.js
```

---

## Local Setup & Environment Configuration

### Prerequisites
- **Node.js `v18+`** and **npm**
- **Supabase Project** (PostgreSQL with migrations in `supabase/migrations/` applied, Auth enabled, and Edge Functions deployed)
- **Optional:** **Python `3.11+`** (for ETL, validation, and connector tests) and **Deno** (for running/deploying Edge Functions locally)

### 1. Install Dependencies

```bash
git clone https://github.com/varesh123456789/Life-Link.git
cd Life-Link
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root *(never commit `.env` or secret values)*:

| Variable | Scope | Required For |
|---|---|---|
| `VITE_SUPABASE_URL` | Frontend | Supabase client initialization |
| `VITE_SUPABASE_ANON_KEY` | Frontend | Public anon API access (governed by RLS) |
| `SUPABASE_URL` | Server / Scripts | Edge Functions & Python stock pipeline |
| `SUPABASE_SERVICE_ROLE_KEY` | Server / Scripts | Edge Functions, staging buffer import, verification & RAG ingestion |
| `GEMINI_API_KEY` | Server / Scripts | Karishma primary LLM (`karishma-gateway`) & RAG embeddings (`ingest-rag-knowledge.mjs`) |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | Edge Function *(optional)* | Automatic Karishma fallback providers during quota/rate-limit cooldowns |
| `GEMINI_MODEL` / `GROQ_MODEL` / `OPENROUTER_MODEL` | Edge Function *(optional)* | Override default provider model names |
| `LifeLink` | Edge Function (`send-pledge-certificate`) | Resend API key for pledge certificate emails |
| `PUBLIC_APP_URL` | Edge Function (`send-pledge-certificate`) | Base URL used inside pledge verification email links |
| `EMAIL_FROM` | Edge Function (`send-pledge-certificate`, optional) | Sender address (defaults to `onboarding@resend.dev`) |

### 3. Run Frontend Development & Build

```bash
npm run dev      # Starts Vite dev server at http://localhost:3000
npm run build    # Builds production bundle into dist/
npm run preview  # Previews production dist/ locally
```

### 4. Re-Ingest Karishma RAG Knowledge *(After Updating Dossier)*

```bash
# Dry-run chunk preview without database writes
node scripts/ingest-rag-knowledge.mjs --dry-run

# Embed docs/LifeLink_Project_Knowledge_Dossier.md (768-dim) into Supabase ai_sources / ai_knowledge_chunks
node scripts/ingest-rag-knowledge.mjs
```

---

## Testing & Verification

| Suite | Command / Location | Coverage |
|---|---|---|
| **Production Build** | `npm run build` | Bundles React app (`dist/`) and verifies Vite resolution |
| **Python Stock Connector & Guards** | `python -m unittest tests/test_api_connector.py tests/test_safety_guard.py tests/test_import_staging.py tests/test_verify_staging_fix.py` | REST parser, canonicalization, validation thresholds, buffer importer & verifier fixes |
| **PostgreSQL RLS Security Suite** | `tests/security/postgres_security_remediation.test.mjs` | Verifies privilege-escalation guards, donor privacy boundaries & RPC locks |
| **Playwright E2E** | `npx playwright test` (`tests/e2e/`) | End-to-end browser flows |
| **Karishma Advanced Evals** | `tests/karishma-advanced/` | Multi-turn safety, clinical refusal, stock accuracy & RAG retrieval benchmarks |
| **Deno Edge Function Tests** | `supabase/functions/karishma-gateway/tests/` & `supabase/functions/send-pledge-certificate/__tests__/` | Gateway adapters, routing, cooldowns & certificate email fencing |
| **PWA Verification** | `node scripts/test-pwa.cjs` | Manifest, icons, and service worker asset checks |

---

## Documentation Index

- [`docs/NATIONAL_STOCK_CONNECTOR.md`](docs/NATIONAL_STOCK_CONNECTOR.md) — Daily stock scraping, validation thresholds, GitHub Actions secrets, and failure recovery runbook
- [`docs/LifeLink_Project_Knowledge_Dossier.md`](docs/LifeLink_Project_Knowledge_Dossier.md) — Authoritative platform knowledge dossier ingested into Karishma's RAG index
- [`docs/SNAPSHOT_blood_stock_import_staging_2026-09-27.md`](docs/SNAPSHOT_blood_stock_import_staging_2026-09-27.md) — Schema & live staging verification snapshot
- [`docs/SNAPSHOT_stock_bank_mapping_2026-10-01.md`](docs/SNAPSHOT_stock_bank_mapping_2026-10-01.md) — Stock-to-bank mapping snapshot (`stock_bank_mapping`)
- [`DESIGN_BASELINE.md`](DESIGN_BASELINE.md) — Frontend visual & editorial design guidelines
- [`CLAUDE.md`](CLAUDE.md) — Concise repository reference and commit conventions

---

## Operational Boundaries & Project Context

- **Not a Medical Provider or Blood Bank:** LifeLink is an informational directory and donor-coordination platform. It never prescribes treatments, authorizes transfusions, or replaces clinical hospital triage and laboratory crossmatching.
- **Daily Sync vs. Live Sensors:** Facility stock numbers update **once daily at 03:30 AM IST** via automated ingestion — not live hospital refrigerator telemetry. Always call the blood bank directly to verify physical unit availability before traveling.
- **Academic Attribution:** Built as a **Community Engineering Project (CEP)** at **Pimpri Chinchwad University**.
- **License:** No `LICENSE` file is currently included in this repository; standard academic/non-commercial ownership applies unless a license is added.
