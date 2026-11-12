# LifeLink — National Blood Donation Coordination Platform

> **LifeLink connects blood donors, requesters, blood-camp organizers, and platform administrators through a verified national blood-bank directory, daily-synchronized stock intelligence, real-time request matching, donation camps, pledge certificates, Karishma AI coordination, an installable PWA, and role-secured dashboards — all backed by PostgreSQL with Row-Level Security.**

**Status:** Implementation-complete (core flows, daily stock connector, Karishma AI gateway + Text-RAG, security remediation, and PWA implemented).
**Project:** Pimpri Chinchwad University — Community Engineering Project (CEP).
**Stack:** React 18 + Vite + Tailwind CSS + Supabase (PostgreSQL + Auth + RLS + RPC + Deno Edge Functions).

---

## Overview

LifeLink addresses the critical gap in emergency blood-donation coordination: when a patient needs blood, locating a compatible donor or the nearest verified blood bank is slow and unreliable. LifeLink provides a **two-tier coordination model**:

1. **Directory-first discovery** — search and filter `4,615` verified national blood-bank facilities by state, city, district, category, and component-capability, enriched with daily-synchronized National Blood Registry stock counts.
2. **Structured escalation to donor matching** — when a facility alone cannot resolve the need, the system supports blood-request creation, group-compatible donor matching, donor responses, donation outcomes, and requester tracking.

The platform also includes **Karishma** (a multi-provider RAG + live tool-calling AI coordination assistant), installable **PWA** desktop/mobile support, public **pledge certificates** (no auth required), **blood-camp discovery/registration**, and full **role-based dashboards** for donors, requesters, organizers, and the super-admin.

**Honest-inventory policy:** Facility stock numbers come from automated **daily synchronization (03:30 AM IST)** — they are **not** real-time refrigerator sensors. Direct phone verification with the blood bank and hospital laboratory crossmatching are always required.

---

## Core Features (Verified in Source)

### Authentication & Roles (`src/context/AuthContext.jsx`, `src/components/auth/ProtectedRoute.jsx`)
- **Supabase Auth** (email/password) with session persistence, token refresh, and redirect handling.
- **Four implemented roles:** `donor`, `requester`, `organizer`, `super_admin`.
- **Role-guarded routes:** `/dashboard/donor`, `/dashboard/requester`, `/dashboard/super-admin`, and `/dashboard/organizer` (any authenticated user).
- **No self-registration for `super_admin`.** (Self-registration in `RegisterPage` permits only `donor` and `requester`.)
- **No `hospital_admin` role** — intentionally removed from architecture.

### Blood Requests (`requests`, `matches`, `donations` tables + RLS)
- Request creation with blood group, required units, urgency level, destination facility, and requester identity.
- Request lifecycle: open → matched → responded → fulfilled / no_show.
- Requester dashboard to inspect regional stock, create requisitions, track matches, and record donation outcomes.

### Blood Matching (`matches` table + ranking logic)
- Compatibility matching by blood group.
- City / location proximity matching.
- Donor reliability score (`src/utils/reliability.js`: base 50, +10 per fulfilled donation capped at 100, −15 per no-show floored at 0) used as tie-breaker.
- Top-match selection and donor notification.
- Match creation, concurrency-safe donor response (`accept` / `decline` via `20261103_respond_to_match_concurrency.sql`), and state transitions via database-level authorization.

### Donor Dashboard (`/dashboard/donor`)
- Profile management (blood group, city, last donation date, reliability score).
- Availability toggle.
- Match notifications, responses, and donation history.
- 90-day donation-cooldown calculation.

### Requester Dashboard (`/dashboard/requester`)
- Regional blood-bank stock search and request creation/tracking.
- Match view (donor contact revealed only after acceptance).
- Outcome recording (`fulfilled` / `no_show`), which updates reliability scores.
- Historical request status.

### Blood Bank Directory (`/directory` — public)
- **National directory:** `4,615` verified blood-bank facility records across India (static JSON: `public/data/blood_banks.json`).
- **Daily synchronized stock integration:** Joins `stock_bank_mapping` (`4,332` deterministic mappings) to `blood_stock_import_staging` (updated daily at `03:30 AM IST` from National Blood Registry feeds).
- Filterable by state, city, district, category, and component-capability.
- Search by facility name, location, district, state, or pincode.
- Pagination, reset filters, and responsive table view.
- Data provenance: derived from National Blood Registry records; enriched via Python pipeline (`scripts/`); static facility JSON + daily synced Supabase stock tables.

> **Important:** Stock counts displayed in the directory are **daily synchronized snapshots (03:30 AM IST)**, not live refrigerator telemetry. Always call the facility directly to confirm physical shelf availability.

### Blood Camps (`blood_camps`, `camp_registrations`)
- **Discovery page:** `/blood-camps` (public) lists verified upcoming and past camps.
- **Organizer dashboard (`/dashboard/organizer`):** create and manage camps; view registrations; manage attendance/status.
- **Super Admin verification (`/dashboard/super-admin`):** verify/unverify camps; cancel upcoming camps; view registration counts per camp.
- **Camp status machine:** `upcoming` → `completed` / `cancelled`; verified flag; owner-organizer enforcement via RLS + triggers (`202610020000_fix_camp_registration_rls.sql`).
- **Registration:** authenticated user self-registration; registration counts shown in admin workspace; target counts supported.

### Pledge (`pledges` table + `create_pledge` RPC + `send-pledge-certificate` Edge Function)
- Multi-step public pledge form (`src/components/pledge/PledgeFormMultiStep.jsx`, Zod + React Hook Form) — no login required.
- **Server-side certificate number generation** via sequence (`pledge_certificate_number_seq`).
- **Atomic email token delivery:** `claim_email_token` / `fail_email_delivery` RPCs fence delivery attempts and dispatch confirmation emails via **Resend API** (`supabase/functions/send-pledge-certificate/index.ts`) with idempotency keys.
- Certificate page (`/pledge/certificate/:certificateNumber`) displays verified pledge info.
- **Security:** client never provides recipient email/name to the email Edge Function; server obtains them from DB after atomic token validation; no arbitrary email sending possible.
- **RLS:** hardened via `202611070001_comprehensive_security_remediation.sql` and pledge remediation migrations (public insert/safe verification only; update/delete blocked).

### Karishma AI Coordination Assistant (`src/components/karishma/`, `supabase/functions/karishma-gateway/`)
- **Global Overlay & Chat UI:** Mounted across the app via `KarishmaFloatingButton` opening `KarishmaOrbOverlay` (animated CSS/particle orb `KarishmaOrb.jsx` + `morph-orb.css`, structured formatting via `KarishmaMarkdownRenderer.jsx`; standalone `src/pages/ChatPage.jsx` also present in source).
- **Edge Gateway (`karishma-gateway` with `verify_jwt = true`):**
  - **Multi-provider LLM failover (`adapters/index.ts`):** Routes requests across **Gemini → Groq → OpenRouter** backed by distributed PostgreSQL cooldown state (`ai_provider_cooldowns`, `lib/cooldown.ts`).
  - **Text-RAG Knowledge Grounding (`lib/orchestrator.ts`, `scripts/ingest-rag-knowledge.mjs`):** Retrieves `768`-dimension `gemini-embedding-001` chunks stored in `ai_sources` and `ai_knowledge_chunks` generated from [`docs/LifeLink_Project_Knowledge_Dossier.md`](docs/LifeLink_Project_Knowledge_Dossier.md).
  - **Live Tools & Route Safety (`lib/tools.ts`, `lib/routes.ts`, `lib/intelligence.ts`):** Queries blood-bank stock, facility listings, and verified blood camps directly from Supabase with provenance receipt validation and strict in-app route allow-listing.
  - **Clinical Guardrails:** Refuses to prescribe medical dosages or authorize transfusions, distinguishes RBC vs. plasma compatibility rules, discloses the 03:30 AM IST daily stock sync boundary, and mandates calling blood banks before traveling.

### Progressive Web App (`public/manifest.json`, `public/sw.js`, `src/hooks/usePwaInstall.js`)
- **Installable Standalone Experience:** Configured in `public/manifest.json` (`LifeLink - Emergency Blood Donation Network`, `display: "standalone"`, theme color `#C8102E`, `#0D0D0D` background).
- **Service Worker & Install Prompt:** Registered in `src/main.jsx` via `src/registerServiceWorker.js`, paired with `src/hooks/usePwaInstall.js` for handling `beforeinstallprompt` install UX.
- **Icon Assets & Verification:** Adaptive `192x192`, `512x512`, maskable icons, Apple touch icon, and favicons under `public/icons/`, managed via `scripts/generate-pwa-icons.cjs` and `scripts/test-pwa.cjs`.

### Super Admin Dashboard (`/dashboard/super-admin`)
- **Platform Overview:** real-time counts (users, donors, requesters, open/matched/fulfilled requests, completed donations).
- **National Blood Banks:** full directory with filters, pagination, stats.
- **Blood Camps:** verification table (status, verified flag, registrations, actions — verify/unverify/cancel).

### Homepage (`/`)
- Hero, metrics carousel, services, directory/network India map (`d3-geo`), blood compatibility guide, FAQ accordion, trust section.
- Navigation (`useHomeNav`) for role-aware routing awareness.
- Privacy/terms links (`/privacy`, `/terms`).

---

## Architecture

```text
Users / Roles (Public · Donor · Requester · Organizer · Super Admin)
        ↓
React 18 SPA + PWA (Vite + React Router DOM + Tailwind CSS + Karishma Overlay)
        ↓  HTTPS + JWT (Supabase Auth)
Supabase Auth + RPC + Deno Edge Functions
   ├── karishma-gateway        (Gemini / Groq / OpenRouter + RAG + Live DB Tools)
   └── send-pledge-certificate (Token-Fenced Resend Email Delivery)
        ↓
PostgreSQL (hosted) + Row-Level Security (RLS) + SECURITY DEFINER RPCs
        ↑                                         ↑
Static JSON dataset (public/data/blood_banks.json)   Daily National Blood Stock Sync
        ↑                                         (GitHub Actions @ 03:30 AM IST)
Python enrichment / geocoding pipeline (scripts/)    scrape -> validate -> buffer -> promote
```

**Key principles:**
- **Client is not the security boundary.** All authorization lives in PostgreSQL RLS and `SECURITY DEFINER` RPCs (e.g., `create_pledge`, `claim_email_token`, `respond_to_match`, `mark_donation_outcome`, `promote_staging_buffer`). Client checks exist only for UX.
- **SERVER-DEFINER authorization:** Operations that must enforce server-derived identity (donation outcome, match response, camp verification, pledge creation, atomic stock promotion) use `SECURITY DEFINER` RPCs or database-level triggers/functions (`camp_verified_immutable_organizer`, `respond_to_match_fix`, etc.).
- **Role-based access control (RBAC):** enforced at database policy level (`users` role model with protected system columns and self-escalation protection via `fix_users_role_self_escalation.sql` and `202611070001_comprehensive_security_remediation.sql`).
- **Protected system-managed fields:** `created_at`, `updated_at`, `email`, and role columns protected via `users_protect_system_columns.sql`, `donor_profiles_protect_system_columns.sql`, and `handle_new_user_harden.sql`.
- **No custom backend server:** All backend logic is Supabase (PostgreSQL + Auth + Edge Functions + RPC). The frontend is a static SPA + PWA.

---

## Tech Stack (Verified from `package.json`)

| Layer | Technology / Version | Notes |
|---|---|---|
| **Frontend framework** | React 18.3.1 | JSX, hooks, Context API |
| **Build tool** | Vite 5.3.4 | `npm run dev` (port `3000`), `npm run build` |
| **Router** | react-router-dom 6.26.0 | `BrowserRouter`, `ProtectedRoute` |
| **Styling** | Tailwind CSS 3.4.6 + PostCSS + Autoprefixer | CSS custom properties (light/dark themes) |
| **Forms / validation** | react-hook-form 7.52.0 + Zod 3.23.8 + `@hookform/resolvers` | Multi-step pledge, registration |
| **State / context** | React Context (`AuthContext`, `ThemeContext`, `ToastContext`) | No external state library |
| **Backend / DB / Edge** | `@supabase/supabase-js` 2.45.0 + Deno | Auth, PostgreSQL RLS, RPCs, Edge Functions |
| **AI & RAG** | Gemini (`gemini-embedding-001` + chat), Groq, OpenRouter | Multi-provider cooldown failover + 768-dim RAG |
| **Geography / data** | `d3-geo` 3.1.1 | India state SVG visualization |
| **Testing / QA** | Vitest 1.6.0, `@playwright/test` 1.63.0, `pg` 8.23.1, Python `unittest`, Deno test | Suites under `tests/` and `supabase/functions/` |

---

## Database Entities (Key Tables — Derived from Migrations)

| Table | Purpose | Notable Security / Features |
|---|---|---|
| `users` | Auth identities + role model | Protected system columns; RLS; role self-escalation blocked; `handle_new_user_harden` applied |
| `donor_profiles` | Donor profile data | RLS; protected fields; profile injection protection; 90-day cooldown & reliability |
| `requests` | Blood request records | RLS; requester visibility rules (`fix_requester_donor_visibility`) |
| `matches` | Donor-request matches | Match response state machine (`fix_match_response_state`, `20261103_respond_to_match_concurrency`) |
| `donations` | Donation outcomes | Authorization fix (`fix_donation_outcome_authorization`); unique constraint fix |
| `pledges` | Public pledge records | RLS (public insert / safe lookup, update/delete blocked); `create_pledge` RPC; `202611070001` hardening |
| `blood_camps` | Camp listings | Owner-organizer enforcement; status machine; super-admin verification (`202610020000_fix_camp_registration_rls`) |
| `camp_registrations` | Camp sign-ups | Authenticated registration rules; count tracking |
| `blood_banks` (dataset / directory) | Facility directory | Static JSON dataset (`4,615` records) + synced DB views |
| `blood_stock_import_staging` & `blood_stock_staging_buffer` | Daily stock staging & atomic shadow buffer | Non-bypassable validation + atomic `promote_staging_buffer()` (`202609150011`, `20260930`) |
| `stock_bank_mapping` | External `source_bank_id` → `blood_bank_id` map | `4,332` facility mappings (`20261000`, `20261001`) |
| `ai_sources` & `ai_knowledge_chunks` | Karishma Text-RAG store | `768`-dim chunks generated from project dossier (`202610210001_karishma_text_rag_mvp`) |
| `ai_provider_cooldowns` | Shared LLM failover state | Tracks provider rate-limit / quota cooldowns across instances (`202611090000`) |

**Core security boundary:** PostgreSQL RLS policies apply to every table. Client-side checks (`ProtectedRoute`, role checks in components) only control UI rendering; they do not authorize data access.

---

## Security Model (Verified via Migrations)

- **Supabase Auth:** JWT-based session with token refresh; `auth.autoRefreshToken`, `persistSession`, `detectSessionInUrl`.
- **Role-based access:** `users.role` (`donor` / `requester` / `organizer` / `super_admin`). Self-escalation blocked (`fix_users_role_self_escalation.sql`, `202611070001_comprehensive_security_remediation.sql`).
- **RLS policies:** Enabled across `pledges`, `users`, `donor_profiles`, `requests`, `matches`, `donations`, `blood_camps`, `camp_registrations`, stock staging, and AI tables.
- **SECURITY DEFINER RPCs:** `create_pledge`, `claim_email_token`, `fail_email_delivery`, `respond_to_match` (with row locking), `mark_donation_outcome`, and `promote_staging_buffer`.
- **Triggers / immutable rules:** `trg_camp_verified_immutable_organizer`, `camp_status_machine`, protected column triggers.
- **Public anon key:** `VITE_SUPABASE_ANON_KEY` is expected frontend configuration (safe — it only reaches RLS-protected endpoints; `SUPABASE_SERVICE_ROLE_KEY`, LLM keys, and Resend keys remain strictly server-side).
- **Corrective & feature migrations (`35` files in `supabase/migrations/`, verified in repo):**
  - `202609150001_users_role_model_cleanup.sql`
  - `202609150002_users_protect_system_columns.sql`
  - `202609150003_donor_profiles_protect_system_columns.sql`
  - `202609150004_handle_new_user_harden.sql`
  - `202609150005_mark_donation_outcome_fix.sql`
  - `202609150006_respond_to_match_fix.sql`
  - `202609150007_blood_camps_owner_organizer.sql`
  - `202609150008_camp_verification_super_admin.sql`
  - `202609150009_camp_registration_rules.sql`
  - `202609150010_camp_status_machine.sql`
  - `202609150011_create_blood_stock_import_staging.sql`
  - `20260917_security_definer_grants.sql`
  - `20260930_atomic_staging_buffer.sql`
  - `20261000_create_stock_bank_mapping.sql`
  - `20261001_repair_stock_bank_mapping.sql`
  - `202610020000_fix_camp_registration_rls.sql`
  - `202610210001_karishma_text_rag_mvp.sql`
  - `20261103_respond_to_match_concurrency.sql`
  - `202611070001_comprehensive_security_remediation.sql`
  - `202611090000_ai_provider_cooldowns.sql`
  - Core & remediation files: `create_pledges_table.sql`, `create_pledge_rpc.sql`, `extend_pledges_table.sql`, `fix_users_rls_role_protection.sql`, `fix_donation_outcome_authorization.sql`, `fix_donation_outcome_unique_constraint.sql`, `fix_donor_profile_protected_fields.sql`, `fix_match_response_state.sql`, `fix_requester_donor_visibility.sql`, `fix_signup_role_and_profile_injection.sql`, `fix_users_role_self_escalation.sql`, `remediate_pledge_01_drop_public_select.sql`, `remediate_pledge_02_protections.sql`
- **DRAFT / NOT DEPLOYED (must not be claimed as applied):**
  - `DRAFT_01_certificate_privacy.sql`
  - `DRAFT_02_pledge_security_FINAL.sql`

---

## Blood Bank Data Pipeline (`scripts/` + `data/` + `public/data/`)

LifeLink combines a static national directory dataset (`4,615` facilities) with an automated daily stock connector:

### Directory & Enrichment Pipeline
- `scripts/build-blood-banks-json.py` — builds `public/data/blood_banks.json` from cleaned CSV sources.
- `scripts/enrich_blood_banks.py` — enriches records (categories, components, metadata).
- `scripts/geocode_blood_banks.py` — parses/geocodes locations and pincodes.
- `scripts/merge_missing_states.py` — merges state-level dataset gaps.
- `scripts/inspect_legacy.py`, `scripts/diagnose_blood_banks.mjs`, `scripts/verify_counts.py`, `scripts/verify_production_repair.py` — diagnostics & verification helpers.
- `scripts/seed/` — database seed files.
- `data/raw/` — cleaned National Blood Registry source CSVs.
- `public/data/blood_banks.json` — `4,615` facility records served to frontend.

### RAG & PWA Scripts
- `scripts/ingest-rag-knowledge.mjs` — deterministic chunking + `gemini-embedding-001` (`768`-dim) ingestion of [`docs/LifeLink_Project_Knowledge_Dossier.md`](docs/LifeLink_Project_Knowledge_Dossier.md) into `ai_sources` & `ai_knowledge_chunks` (supports `--dry-run`).
- `scripts/generate-pwa-icons.cjs` & `scripts/test-pwa.cjs` — generates and verifies PWA manifest/icon assets.

---

## National Blood Registry Stock Connector & Daily Refresh

LifeLink includes an automated, production-safe daily stock ingestion pipeline connecting MoHFW National Blood Registry stock figures to Supabase `blood_stock_import_staging`:

- **Pipeline Architecture (`scripts/run_connector.py`):** Scrape (`scripts/scrape_national_stock.py`) → Safety Guard Validation (`scripts/validate_stock.py`) → Shadow Buffer Load & Atomic Promotion (`scripts/import_staging.py` → `promote_staging_buffer()`) → Post-Import Verification (`scripts/verify_staging.py`).
- **Safety Guard:** Enforces strict validation thresholds (`>= 30` states, `>= 3,000` unique banks, `>= 75,000` stock rows, `<= 20%` drop from live DB, valid `bank_<16hex>` IDs and canonical blood groups). Destructive staging replacement is **aborted** if validation fails, keeping existing production stock data `100%` untouched.
- **Daily Automation:** Scheduled via GitHub Actions (`.github/workflows/daily-stock-refresh.yml`) daily at **03:30 AM IST (`0 22 * * *` UTC)**. Supports manual testing via `workflow_dispatch` (`dry_run`, `state`, `skip_validation`).
- **Run Monitoring:** Generates persistent run records (`reports/latest_run.json`), outputs markdown summaries to `$GITHUB_STEP_SUMMARY`, and retains workflow artifacts for `30` days.
- **Full Documentation:** See [`docs/NATIONAL_STOCK_CONNECTOR.md`](docs/NATIONAL_STOCK_CONNECTOR.md) for architecture details, validation thresholds, GitHub secrets, and recovery instructions.

---

## Project Structure (Actual from Repository)

```text
.
├── .github/workflows/
│   └── daily-stock-refresh.yml           # Scheduled daily National Blood Registry sync (03:30 AM IST)
├── src/
│   ├── main.jsx                          # React root + PWA service worker registration
│   ├── App.jsx                           # Routes (BrowserRouter, ProtectedRoute, role-gated)
│   ├── index.css                         # Tailwind CSS setup & theme tokens
│   ├── registerServiceWorker.js          # /sw.js registration helper
│   ├── hooks/
│   │   └── usePwaInstall.js              # Interactive PWA install prompt hook
│   ├── lib/
│   │   └── supabaseClient.js             # Supabase client from VITE_SUPABASE_URL / ANON_KEY
│   ├── context/
│   │   ├── AuthContext.jsx               # Auth state, role, session
│   │   ├── ThemeContext.jsx              # Light/dark theme
│   │   └── ToastContext.jsx              # Toast notifications
│   ├── components/
│   │   ├── auth/                         # ProtectedRoute, DonorRegistrationForm, RequesterRegistrationForm
│   │   ├── common/                       # SkipToContent, ToastContainer, BackToTop, PrivacyNotice, Navbar, Modal, Badge, Button, Input, Select, Spinner, SkeletonLoader, EmptyState, ErrorBoundary, CopyButton, Callout, Card, ProfileEditModal, ThemeToggle, IconButton
│   │   ├── homepage/                     # Hero, HeroMetricsCarousel, ServicesSection, ServicesTabs, FAQSection, TrustSection, FinalCTA, NetworkSection, BloodCompatibility, HomeFooter, HomeNav, useHomeNav
│   │   ├── karishma/                     # KarishmaFloatingButton, KarishmaOrbOverlay, KarishmaOrb, KarishmaMarkdownRenderer, morph-orb.css
│   │   └── pledge/                       # PledgeForm, PledgeFormMultiStep, CertificatePage
│   ├── pages/
│   │   ├── HomePage.jsx
│   │   ├── LoginPage.jsx
│   │   ├── RegisterPage.jsx
│   │   ├── PledgePage.jsx
│   │   ├── BloodCampsPage.jsx
│   │   ├── BloodBankDirectoryPage.jsx    # /directory (public)
│   │   ├── ChatPage.jsx                  # Standalone Karishma chat view
│   │   ├── PrivacyPage.jsx
│   │   ├── TermsPage.jsx
│   │   ├── StyleGuide.jsx
│   │   └── dashboard/
│   │       ├── DonorDashboardPage.jsx
│   │       ├── RequesterDashboardPage.jsx
│   │       ├── OrganizerDashboardPage.jsx
│   │       └── SuperAdminDashboardPage.jsx
│   ├── utils/                            # ageCalculator, bloodGroups, cities, indianStatesDistricts, reliability
│   └── data/                             # indiaStatesGeo.js
├── supabase/
│   ├── config.toml                       # Supabase project_id & verify_jwt = true config
│   ├── local_fixtures/                   # Local fixture SQL scripts
│   ├── migrations/                       # 35 SQL migrations (core, RLS remediation, stock buffer, RAG, cooldowns)
│   └── functions/
│       ├── karishma-gateway/             # Deno Edge Function: Gemini/Groq/OpenRouter + RAG + live DB tools
│       └── send-pledge-certificate/      # Deno Edge Function: Resend token-validated email
├── public/
│   ├── manifest.json                     # PWA Web App Manifest
│   ├── sw.js                             # PWA Service Worker
│   ├── icons/                            # Standard & maskable PWA icons + favicons
│   └── data/
│       └── blood_banks.json              # 4,615 facility records (static dataset)
├── data/
│   └── raw/                              # Cleaned source CSVs
├── scripts/                              # Python stock pipeline, build/geocode scripts, seed/, ingest-rag-knowledge.mjs, PWA scripts
├── tests/
│   ├── e2e/                              # Playwright end-to-end tests
│   ├── security/                         # PostgreSQL security remediation tests
│   ├── karishma-advanced/                # Karishma multi-turn evaluators, RAG benchmarks & reports
│   └── test_*.py                         # Python connector, staging buffer, safety guard & verifier tests
├── docs/
│   ├── ai-chatbot/                       # Karishma design & architecture docs
│   ├── snapshots/                        # Historical schema snapshots
│   ├── LifeLink_Project_Knowledge_Dossier.md   # Authoritative RAG knowledge corpus
│   ├── NATIONAL_STOCK_CONNECTOR.md       # Daily stock connector & operations guide
│   ├── SNAPSHOT_blood_stock_import_staging_2026-09-27.md
│   └── SNAPSHOT_stock_bank_mapping_2026-10-01.md
├── DESIGN_BASELINE.md                    # Visual design baseline
├── CLAUDE.md                             # Concise repository assistant reference
├── package.json                          # React 18 + Vite + Tailwind + Supabase + Vitest + Playwright
├── vite.config.js                        # Vite dev server config (port 3000)
└── README.md                             # This file
```

---

## Routes (Verified from `src/App.jsx`)

| Route | Protection | Description |
|---|---|---|
| `/` | Public | `HomePage` (hero, metrics, directory teaser, services, FAQ) |
| `/login` | Public | `LoginPage` (Supabase Auth) |
| `/register` | Public | `RegisterPage` (donor / requester split forms) |
| `/pledge` | Public | `PledgePage` (multi-step public pledge) |
| `/pledge/certificate/:certificateNumber` | Public | `CertificatePage` (verified pledge display) |
| `/privacy` | Public | `PrivacyPage` |
| `/terms` | Public | `TermsPage` |
| `/blood-camps` | Public | `BloodCampsPage` (discover & register for verified camps) |
| `/directory` | Public | `BloodBankDirectoryPage` (directory & synced stock search/filter) |
| `/style-guide` | Public | `StyleGuide` (design system reference) |
| `/dashboard/donor` | `role="donor"` | `DonorDashboardPage` |
| `/dashboard/requester` | `role="requester"` | `RequesterDashboardPage` |
| `/dashboard/super-admin` | `role="super_admin"` | `SuperAdminDashboardPage` |
| `/dashboard/organizer` | Auth required | `OrganizerDashboardPage` (any authenticated user) |
| `*` | — | Redirect to `/` |

*(Karishma AI mounts globally across routes via `KarishmaFloatingButton` → `KarishmaOrbOverlay`; `src/pages/ChatPage.jsx` also exists in source.)*

---

## Local Development

### Requirements
- Node.js `v18+` and npm
- A Supabase project with Auth + PostgreSQL + Edge Functions enabled
- *(Optional)* Python `3.11+` for stock ETL scripts/unit tests and Deno for running/deploying Edge Functions locally

### Installation

```bash
git clone https://github.com/varesh123456789/Life-Link.git
cd Life-Link
npm install
```

### Environment Variables (`.env` — do NOT commit secrets)

| Variable | Required | Purpose | Exposure |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Supabase project URL | Frontend-safe (public URL) |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anon / publishable key | Frontend-safe (RLS enforces authorization) |
| `SUPABASE_URL` | Server / Scripts | Supabase project URL | Server / Edge Functions / CI |
| `SUPABASE_SERVICE_ROLE_KEY` | Server / Scripts | Admin DB access for stock buffer import, verification & RAG ingestion | **Server-only** (never expose to browser) |
| `GEMINI_API_KEY` | Server / Scripts | Karishma primary LLM & `gemini-embedding-001` RAG ingestion | **Server-only** |
| `GROQ_API_KEY` / `OPENROUTER_API_KEY` | Optional (Edge) | Fallback LLM providers inside `karishma-gateway` | **Server-only** |
| `GEMINI_MODEL` / `GROQ_MODEL` / `OPENROUTER_MODEL` | Optional (Edge) | Override default LLM model IDs in `karishma-gateway` | **Server-only** |
| `LifeLink` | Edge (`send-pledge-certificate`) | Resend API key used to deliver pledge certificate emails | **Server-only** |
| `PUBLIC_APP_URL` / `EMAIL_FROM` | Edge (`send-pledge-certificate`) | Certificate verification base URL & sender email (`EMAIL_FROM` defaults to `onboarding@resend.dev`) | **Server-only** |

### Running & RAG Ingestion

```bash
npm run dev     # Vite dev server at http://localhost:3000
npm run build   # Production static build → dist/
npm run preview # Preview production build locally

# Optional: preview or update Karishma RAG vectors from docs/LifeLink_Project_Knowledge_Dossier.md
node scripts/ingest-rag-knowledge.mjs --dry-run
node scripts/ingest-rag-knowledge.mjs
```

---

## Testing & Verification

The project includes automated unit, security, E2E, PWA, and AI evaluation test suites alongside security verification:

| Area | Suite / Command | Notes |
|---|---|---|
| Production Build | `npm run build` | Bundles Vite React SPA (`dist/`) |
| Python Stock Connector & Guards | `python -m unittest tests/test_api_connector.py tests/test_safety_guard.py tests/test_import_staging.py tests/test_verify_staging_fix.py` | API parsing, safety thresholds, atomic buffer importer & verifier fixes |
| PostgreSQL Security Remediation | `tests/security/postgres_security_remediation.test.mjs` | Validates RLS role guards, donor contact boundaries & RPC protections |
| Playwright E2E | `npx playwright test` (`tests/e2e/`) | Browser end-to-end checks |
| Karishma AI & RAG Evaluations | `tests/karishma-advanced/` | Multi-turn safety, clinical refusal, stock accuracy & RAG retrieval benchmarks |
| Deno Edge Function Tests | `supabase/functions/karishma-gateway/tests/` & `supabase/functions/send-pledge-certificate/__tests__/` | Adapter routing, cooldowns, guardrails & pledge email token fencing |
| PWA Asset Verification | `node scripts/test-pwa.cjs` | Verifies manifest, service worker, and icon sizes |

---

## Current Status (Verified in Source)

- [x] React 18 SPA with Vite, Tailwind CSS, React Router
- [x] Supabase Auth (email/password) with role model (`donor`, `requester`, `organizer`, `super_admin`)
- [x] RLS policies + SECURITY DEFINER RPCs across core tables (with `202611070001_comprehensive_security_remediation.sql`)
- [x] Role-based dashboards (donor, requester, organizer, super-admin)
- [x] Blood request creation + lifecycle + outcome recording + concurrency-safe `respond_to_match`
- [x] Blood matching with compatibility, location, reliability ranking
- [x] Donor response + donation outcome updates + 90-day cooldown
- [x] Blood bank directory (`4,615` facilities; filter/search/pagination at `/directory`)
- [x] Daily National Blood Stock Connector (GitHub Actions `03:30 AM IST`, safety guard validation, shadow staging buffer & `stock_bank_mapping`)
- [x] Blood camps (discovery, self-registration, organizer management, super-admin verification, cancellation)
- [x] Public pledge form + server-generated certificates + atomic Resend email tokens
- [x] Karishma AI Assistant (`karishma-gateway` with Gemini/Groq/OpenRouter cooldown failover, `768`-dim Text-RAG, live DB tools, clinical safety guardrails)
- [x] Installable PWA (`public/manifest.json`, `public/sw.js`, icons, install hook)
- [x] Automated test suites (`tests/e2e/`, `tests/security/`, `tests/karishma-advanced/`, Python connector tests, Deno Edge tests)
- [ ] Live hospital refrigerator sensor / sub-daily real-time telemetry (stock updates once daily at `03:30 AM IST`)
- [ ] External SMS / push notification provider (in-app notifications + Resend pledge emails only)
- [ ] Production hosting config (`vercel.json`, `netlify.toml`, `Dockerfile`) / `sitemap.xml` / `robots.txt` / analytics

---

## Known Limitations & Honest Disclosures

- **Daily Sync ≠ Live Refrigerator Sensors:** Blood stock numbers update **once daily at 03:30 AM IST** via automated National Blood Registry ingestion and fluctuate continuously throughout the day. Direct phone confirmation with the blood bank is always required before traveling.
- **Matching is deterministic/rule-based:** Requests match compatible donors using blood group, location, cooldown eligibility, and reliability score.
- **No external SMS / push notification pipeline configured:** `send-pledge-certificate` dispatches confirmation emails via Resend; match coordination relies on platform database/UI views.
- **No public CAPTCHA / hosting manifest / analytics / SEO files configured:** No `vercel.json`, `netlify.toml`, `robots.txt`, `sitemap.xml`, or analytics SDK is present in the repository.
- **Some draft SQL files remain unapplied:** `DRAFT_01_certificate_privacy.sql` and `DRAFT_02_pledge_security_FINAL.sql` in `supabase/migrations/` are unapplied reference drafts and should not be treated as deployed.

---

## CEP Project Context & License

- **Institution:** Pimpri Chinchwad University — Community Engineering Project (CEP).
- **Purpose:** Demonstrate full-stack web development, PostgreSQL security (`RLS` + `SECURITY DEFINER`), role-based access control, automated Python ETL pipelines with safety validation, RAG-grounded multi-provider AI orchestration, PWA engineering, and automated security/QA verification.
- **Project name:** LifeLink (national blood donation coordination platform).
- **License:** No `LICENSE` file exists in the repository; standard academic/non-commercial use applies unless explicitly licensed otherwise.
