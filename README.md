# LifeLink — National Blood Donation Coordination Platform

> **LifeLink connects blood donors, emergency requesters, blood-camp organizers, and platform administrators through a verified national blood-bank directory, real-time request matching, donation camps, verifiable pledge certificates, an AI coordination assistant (Karishma), and an installable PWA — backed by Supabase PostgreSQL with Row-Level Security.**

**Status:** Core platform, daily stock ingestion pipeline, PWA support, and Karishma AI gateway implemented.
**Project:** Pimpri Chinchwad University — Community Engineering Project (CEP).
**Stack:** React 18 + Vite + Tailwind CSS + Supabase (PostgreSQL, Auth, RLS, RPC, Deno Edge Functions).

---

## Overview

LifeLink addresses the coordination gap in emergency blood discovery and donor matching across India through a **two-tier model**:

1. **Directory-first discovery** — search and filter `4,615` national blood-bank facilities by state, city, district, category, and component capability, alongside daily-synchronized National Blood Registry blood-stock records.
2. **Structured escalation to donor matching** — when facility lookup alone does not resolve an urgent need, requesters can submit blood requisitions to match compatible donors by blood group, location, and reliability score.

The platform also provides **Karishma** (an AI coordination assistant grounded via RAG and live directory/camp/stock tool queries), public **pledge certificates** (no authentication required), **blood-camp discovery and organizer management**, **installable PWA support**, and **role-protected dashboards**.

> **Clinical & Inventory Boundary:** LifeLink is an informational directory and coordination tool — **not** a blood bank or medical provider. Blood-stock figures are synchronized daily (not real-time refrigerator sensors), and blood components are not medically interchangeable. Users must always confirm live unit availability directly with the blood bank and rely on hospital laboratory crossmatching.

---

## Core Features (Verified in Source)

### Authentication & Roles (`src/context/AuthContext.jsx`, `src/components/auth/ProtectedRoute.jsx`)
- **Supabase Auth** (email/password) with session persistence, automatic token refresh, and role-aware routing.
- **Four roles:** `donor`, `requester`, `organizer`, `super_admin`.
- **Protected routes:** `/dashboard/donor`, `/dashboard/requester`, `/dashboard/super-admin`, and `/dashboard/organizer` (any authenticated user).
- **Self-registration** is limited to `donor` and `requester`; `super_admin` cannot be self-assigned.

### Karishma AI Coordination Assistant (`src/components/karishma/`, `supabase/functions/karishma-gateway/`)
- **Global Overlay UI:** Mounted across the app via `KarishmaFloatingButton`, opening `KarishmaOrbOverlay` with an animated particle-sphere `KarishmaOrb` (`morph-orb.css`) and rich structured responses via `KarishmaMarkdownRenderer` (standalone `src/pages/ChatPage.jsx` also present).
- **Edge Gateway (`karishma-gateway`):** Orchestrates conversational intent (`lib/orchestrator.ts`), Gemini LLM calls with provider cooldown fallback (`lib/cooldown.ts`, `ai_provider_cooldowns`), grounded RAG knowledge lookup (`ai_sources`, `ai_knowledge_chunks`), in-app navigation link validation (`lib/routes.ts`), and live database/directory/camp tool execution (`lib/tools.ts`).
- **Clinical Guardrails:** Refuses medical dosing or transfusion advice, enforces component-clarification notices, and links users directly to `/directory`, `/blood-camps`, and role dashboards.

### Progressive Web App (`public/manifest.json`, `public/sw.js`, `src/hooks/usePwaInstall.js`)
- **Installable Desktop & Mobile PWA:** Standalone `manifest.json` (`LifeLink - Emergency Blood Donation Network`), standard and maskable icons (`192x192`, `512x512`, Apple touch icon, favicons), service worker registration (`src/registerServiceWorker.js`), and interactive install prompt handling (`usePwaInstall.js`).

### Blood Bank Directory & Daily Stock Sync (`/directory`)
- **Facility directory:** `4,615` blood-bank records served from `public/data/blood_banks.json` with filters by state, city, district, category, component capability, and search.
- **Daily National Blood Registry stock connector:** Automated scraping, validation, staging import, and mapping (`blood_stock_import_staging`, `stock_bank_mapping`) via `.github/workflows/daily-stock-refresh.yml` and `scripts/`, powering facility stock views and Karishma stock answers.

### Blood Requests, Matching & Dashboards
- **Donor Dashboard (`/dashboard/donor`):** Availability toggle, 90-day donation cooldown calculation, match notifications, accept/decline responses, donation history, and reliability score tracking (`utils/reliability.js`).
- **Requester Dashboard (`/dashboard/requester`):** Regional blood-bank stock lookup, emergency request creation, match visibility (donor contact shown after acceptance), and donation outcome recording (`fulfilled` / `no_show`).
- **Organizer Dashboard (`/dashboard/organizer`):** Create and manage blood donation camps and track attendee registrations.
- **Super Admin Dashboard (`/dashboard/super-admin`):** Live platform metrics, directory inspection, camp verification/cancellation, and system oversight.

### Blood Camps (`/blood-camps`) & Pledges (`/pledge`)
- **Blood Camps:** Public listing and filtering of upcoming/past drives with donor/user registration (`blood_camps`, `camp_registrations`).
- **Public Pledge & Certificates:** Multi-step Zod-validated pledge form (`PledgeFormMultiStep.jsx`), atomic `create_pledge` RPC using `pledge_certificate_number_seq`, one-time token email dispatch (`send-pledge-certificate` Edge Function), and verifiable certificate lookup at `/pledge/certificate/:certificateNumber`.

---

## Architecture

```
Users / Roles (Public, Donor, Requester, Organizer, Super Admin)
        ↓
React 18 SPA + PWA (Vite + React Router DOM + Tailwind CSS)
        ↓  HTTPS + JWT (Supabase Auth)
Supabase (PostgreSQL + RLS + SECURITY DEFINER RPCs)
   ├── Edge Function: karishma-gateway (LLM + RAG + DB Tools)
   └── Edge Function: send-pledge-certificate (Token-Validated Email)
        ↑
Daily Stock Pipeline (.github/workflows/daily-stock-refresh.yml + scripts/)
Static Facility Dataset (public/data/blood_banks.json)
```

**Security Principles:**
- **PostgreSQL RLS & `SECURITY DEFINER` RPCs are the security boundary** — client-side route guards control UI only.
- Protected system columns and role-escalation protections are enforced via database triggers and grants.
- Public `VITE_SUPABASE_ANON_KEY` is used by the frontend; `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and SMTP credentials stay strictly server-side in Edge Functions and CI/local `.env` scripts.

---

## Tech Stack (Verified from `package.json`)

| Layer | Technology / Version | Notes |
|---|---|---|
| **Frontend framework** | React `18.3.1` | Hooks, Context API, functional components |
| **Build tool** | Vite `5.3.4` | Dev server on port `3000`, `vite build` |
| **Router** | react-router-dom `6.26.0` | `BrowserRouter`, `ProtectedRoute` |
| **Styling** | Tailwind CSS `3.4.6` + PostCSS + Autoprefixer | Custom light/dark editorial medical theme |
| **Forms & validation** | react-hook-form `7.52.0` + Zod `3.23.8` + `@hookform/resolvers` | Multi-step pledge and registration forms |
| **Backend & Edge** | `@supabase/supabase-js` `2.45.0` + Deno / TypeScript | Auth, PostgreSQL RLS/RPCs, Edge Functions |
| **Maps / Geo** | `d3-geo` `3.1.1` | Interactive India state SVG map (`NetworkSection`) |
| **Testing** | Vitest `1.6.0`, `@playwright/test` `1.63.0`, `pg` `8.23.1`, Python / Deno tests | Suites under `tests/` and Edge Function tests |

---

## Database Entities & Migrations

Core PostgreSQL tables and migrations (`35` SQL files in `supabase/migrations/`):

| Area | Key Tables | Purpose & Hardening |
|---|---|---|
| **Core Users & Donors** | `users`, `donor_profiles` | RBAC roles, protected system columns, self-escalation & profile-injection guards |
| **Coordination & Matching** | `requests`, `matches`, `donations` | State machines, concurrency-safe `20261103_respond_to_match_concurrency.sql`, outcome authorization |
| **Camps** | `blood_camps`, `camp_registrations` | Owner-organizer enforcement, super-admin verification, registration RLS (`202610020000`) |
| **Pledges & Security** | `pledges`, `certificate_lookup_logs` | Server sequence, one-time token delivery & hardened remediation (`202611070001_comprehensive_security_remediation.sql`) |
| **Stock Sync** | `blood_stock_import_staging`, `stock_bank_mapping` | Atomic staging buffer (`20260930_atomic_staging_buffer.sql`) and facility mapping (`20261000`, `20261001`) |
| **Karishma AI & RAG** | `ai_sources`, `ai_knowledge_chunks`, `ai_provider_cooldowns` | Text RAG chunks (`202610210001_karishma_text_rag_mvp.sql`) and LLM cooldown state (`202611090000_ai_provider_cooldowns.sql`) |

> **Draft note:** `supabase/migrations/DRAFT_01_certificate_privacy.sql` and `DRAFT_02_pledge_security_FINAL.sql` remain unapplied reference drafts alongside fixture drafts in `supabase/local_fixtures/`.

---

## Project Structure

```
.
├── .github/workflows/
│   └── daily-stock-refresh.yml           # Scheduled daily National Blood Registry stock sync (03:30 AM IST)
├── src/
│   ├── main.jsx                          # React entry + service worker registration
│   ├── App.jsx                           # Router, providers, global utilities & Karishma button
│   ├── index.css                         # Tailwind & design system tokens
│   ├── registerServiceWorker.js          # /sw.js registration helper
│   ├── context/                          # AuthContext, ThemeContext, ToastContext
│   ├── hooks/                            # usePwaInstall
│   ├── lib/supabaseClient.js             # Supabase client initialization
│   ├── components/
│   │   ├── auth/                         # ProtectedRoute, DonorRegistrationForm, RequesterRegistrationForm
│   │   ├── common/                       # Navbar, Modal, Button, Card, Input, Select, Badge, etc.
│   │   ├── homepage/                     # Hero, HeroMetricsCarousel, NetworkSection, BloodCompatibility, etc.
│   │   ├── karishma/                     # KarishmaFloatingButton, KarishmaOrbOverlay, KarishmaOrb, KarishmaMarkdownRenderer
│   │   └── pledge/                       # PledgeForm, PledgeFormMultiStep, CertificatePage
│   ├── pages/                            # Public, legal, directory, camps, chat, style guide & dashboard/
│   ├── data/indiaStatesGeo.js            # India SVG map coordinates
│   └── utils/                            # ageCalculator, bloodGroups, cities, indianStatesDistricts, reliability
├── public/
│   ├── manifest.json                     # PWA Web App Manifest
│   ├── sw.js                             # Service Worker
│   ├── icons/                            # PWA & favicon PNG/SVG assets
│   └── data/blood_banks.json             # 4,615 static blood-bank facility records
├── supabase/
│   ├── config.toml                       # Supabase project & Edge Function configuration
│   ├── migrations/                       # 35 SQL migration files
│   ├── local_fixtures/                   # Local DB test fixtures
│   └── functions/
│       ├── karishma-gateway/             # Karishma AI Edge Function (adapters, orchestrator, tools, routes, tests)
│       └── send-pledge-certificate/      # Pledge certificate email Edge Function + unit tests
├── scripts/                              # National Blood Registry Python ETL, seed/, RAG ingestion, PWA icon/check scripts
├── tests/                                # e2e/, security/, karishma-advanced/, Python pipeline tests
├── data/raw/                             # Cleaned National Blood Registry source CSVs
├── docs/                                 # Project Knowledge Dossier, connector spec, snapshots, ai-chatbot/ specs
├── index.html                            # Vite HTML entry + PWA manifest/meta links
├── package.json                          # Dependencies & Vite scripts
├── vite.config.js                        # Vite config (server port 3000)
├── tailwind.config.js                    # Tailwind configuration
├── README.md
└── CLAUDE.md
```

---

## Routes (`src/App.jsx`)

| Route | Access | Component |
|---|---|---|
| `/` | Public | `HomePage` |
| `/login` | Public | `LoginPage` |
| `/register` | Public | `RegisterPage` |
| `/pledge` | Public | `PledgePage` |
| `/pledge/certificate/:certificateNumber` | Public | `CertificatePage` |
| `/privacy` | Public | `PrivacyPage` |
| `/terms` | Public | `TermsPage` |
| `/directory` | Public | `BloodBankDirectoryPage` |
| `/blood-camps` | Public | `BloodCampsPage` |
| `/style-guide` | Public | `StyleGuide` |
| `/dashboard/donor` | `role="donor"` | `DonorDashboardPage` |
| `/dashboard/requester` | `role="requester"` | `RequesterDashboardPage` |
| `/dashboard/super-admin` | `role="super_admin"` | `SuperAdminDashboardPage` |
| `/dashboard/organizer` | Authenticated | `OrganizerDashboardPage` |
| `*` | — | Redirect to `/` |

*(Note: `src/pages/ChatPage.jsx` also exists in source; in `App.jsx`, Karishma is currently exposed globally as an overlay via `KarishmaFloatingButton`.)*

---

## Local Development

### Requirements
- Node.js `v18+` and npm
- Supabase project (PostgreSQL + Auth + Edge Functions)
- Optional: Python `3` for ETL/pipeline scripts and Deno for running/deploying Edge Functions locally

### Installation & Running

```bash
git clone https://github.com/varesh123456789/Life-Link.git
cd lifelink-app
npm install
npm run dev     # Vite dev server at http://localhost:3000
npm run build   # Production build -> dist/
npm run preview # Preview production build locally
```

### Environment Variables (`.env` — never commit secrets)

| Variable | Scope | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Frontend | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend | Public anon key (enforced by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server / Scripts only | Edge Functions (`karishma-gateway`, `send-pledge-certificate`) & admin ingestion scripts |
| `GEMINI_API_KEY` | Server / Scripts only | Karishma LLM gateway & RAG ingestion |

---

## National Blood Registry Daily Stock Connector & Testing

- **Daily Ingestion Pipeline:** Scheduled via `.github/workflows/daily-stock-refresh.yml` (`scrape_national_stock.py` → `validate_stock.py` safety guard → `import_staging.py` → `verify_staging.py`). Destructive staging swaps abort automatically if row/state/bank thresholds fail. See [docs/NATIONAL_STOCK_CONNECTOR.md](docs/NATIONAL_STOCK_CONNECTOR.md).
- **RAG Ingestion:** `scripts/ingest-rag-knowledge.mjs` ingests grounded knowledge (such as `docs/LifeLink_Project_Knowledge_Dossier.md`) into `ai_sources` and `ai_knowledge_chunks`.
- **PWA Helpers:** `scripts/generate-pwa-icons.cjs` and `scripts/test-pwa.cjs`.
- **Test Suites (`tests/` & Edge Function tests):**
  - `tests/e2e/` — Playwright browser end-to-end checks
  - `tests/security/postgres_security_remediation.test.mjs` — PostgreSQL RLS & security remediation verification
  - `tests/karishma-advanced/` — Karishma multi-turn evaluators, gateway suites, and archived run baselines
  - `tests/test_*.py` — Python ETL & safety-guard unit tests
  - `supabase/functions/karishma-gateway/tests/` & `supabase/functions/send-pledge-certificate/__tests__/` — Deno Edge Function tests

---

## Known Limitations & Disclosures

- **Stock sync cadence vs real-time sensors:** Inventory records come from daily National Blood Registry scrapes (with safety validation) plus static directory metadata (`public/data/blood_banks.json`); physical stock changes constantly, so direct phone verification with the blood bank is always necessary.
- **No external SMS push pipeline:** Donor-requester coordination happens inside platform dashboards; email delivery is handled for pledge certificates.
- **No public CAPTCHA / WAF / analytics / hosting manifest:** Not currently configured in the repository (no `vercel.json`, `netlify.toml`, `robots.txt`, or analytics SDK).

---

## CEP Project Context & License

- **Institution:** Pimpri Chinchwad University — Community Engineering Project (CEP).
- **License:** No `LICENSE` file is included; academic/non-commercial project terms apply unless a license is added.
