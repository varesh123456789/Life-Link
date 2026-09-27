# LifeLink — National Blood Donation Coordination Platform

> **LifeLink connects blood donors, requesters, blood-camp organizers, and platform administrators through a verified national blood-bank directory, real-time request matching, donation camps, pledge certificates, and role-secured dashboards — all backed by PostgreSQL with Row-Level Security.**

**Status:** Implementation-complete (core flows verified via QA / manual review).
**Project:** Pimpri Chinchwad University — Community Engineering Project (CEP).
**Stack:** React 18 + Vite + Tailwind CSS + Supabase (PostgreSQL + Auth + Edge Functions).

---

## Overview

LifeLink addresses the critical gap in emergency blood-donation coordination: when a patient needs blood, locating a compatible donor or the nearest verified blood bank is slow and unreliable. LifeLink provides a **two-tier coordination model**:

1. **Directory-first discovery** — search and filter thousands of verified national blood-bank facilities by state, city, category, and component-capability.
2. **Structured escalation to donor matching** — when a facility alone cannot resolve the need, the system supports blood-request creation, group-compatible donor matching, donor responses, donation outcomes, and requester tracking.

The platform also supports public **pledge certificates** (no auth required), **blood-camp discovery/registration**, and full **role-based dashboards** for donors, requesters, organizers, and the super-admin.

**Honest-directory policy:** Directory listings describe the *facility*, not live blood-unit inventory. Real-time stock counts are **not** provided. Direct facility contact is always required.

---

## Core Features (Verified in Source)

### Authentication & Roles (`src/context/AuthContext.jsx`, `ProtectedRoute.jsx`)
- **Supabase Auth** (email/password) with session persistence, token refresh, and redirect handling.
- **Four implemented roles:** `donor`, `requester`, `organizer`, `super_admin`.
- **Role-guarded routes:** `/dashboard/donor`, `/dashboard/requester`, `/dashboard/super-admin`, and `/dashboard/organizer` (any authenticated user).
- **No self-registration for `super_admin`.**
- **No `hospital_admin` role** — intentionally removed from architecture.

### Blood Requests (`requests`, `matches`, `donations` tables + RLS)
- Request creation with blood group, required units, urgency level, destination facility, and requester identity.
- Request lifecycle: open → matched → responded → fulfilled / no_show.
- Requester dashboard to view, track, and record donation outcomes.

### Blood Matching (`matches` table + ranking logic)
- Compatibility matching by blood group.
- City / location proximity matching.
- Donor reliability score (base 50, +10 per fulfilled donation capped at 100, −15 per no-show floored at 0) used as tie-breaker.
- Top-match selection and donor notification.
- Match creation, donor response (accept/decline), and state transitions via database-level authorization.

### Donor Dashboard (`/dashboard/donor`)
- Profile management (blood group, city, last donation date, reliability score).
- Availability toggle.
- Match notifications, responses, and donation history.
- 90-day donation-cooldown calculation.

### Requester Dashboard (`/dashboard/requester`)
- Request creation and tracking.
- Match view (donor contact revealed only after acceptance).
- Outcome recording (`fulfilled` / `no_show`), which updates reliability scores.
- Historical request status.

### Blood Bank Directory (`/directory` — public)
- **National directory:** 4,615 verified blood-bank facility records across India (static JSON: `public/data/blood_banks.json`).
- Filterable by state, city, district, category, and component-capability.
- Search by facility name, location, district, state, or pincode.
- Pagination, reset filters, and responsive table view.
- Data provenance: derived from e-RaktKosh-derived dataset; enriched via Python pipeline (`scripts/`); static JSON dataset served to frontend.

> **Important:** This is a *directory*, not a live inventory system. Facility-level blood-unit/component quantity data is **not** currently available.

### Blood Camps (`blood_camps`, `camp_registrations`)
- **Discovery page:** `/blood-camps` (public) lists upcoming and past camps.
- **Organizer dashboard:** create and manage camps; view registrations; manage status.
- **Super Admin verification:** verify/unverify camps; cancel upcoming camps; view registration counts per camp.
- **Camp status machine:** `upcoming` → `completed` / `cancelled`; verified flag; owner-organizer enforcement via RLS + triggers.
- **Registration:** donor-only registration behavior; registration counts shown in admin workspace; target counts supported.

### Pledge (`pledges` table + `create_pledge` RPC + `send-pledge-certificate` edge function)
- Public pledge form (no auth): full name, email, city, age confirmation, pledge confirmation.
- **Server-side certificate number generation** via sequence (`pledge_certificate_number_seq`).
- **One-time email token** validation (`validate_email_token`) — token consumed atomically after validation; expires in 5 minutes.
- Certificate page (`/pledge/certificate/:certificateNumber`) displays verified pledge info.
- **Security:** client never provides email/name to the email function; server obtains from DB after token validation; no arbitrary email sending possible.
- **RLS:** public insert allowed; public read allowed (safe fields only); update/delete blocked.

### Super Admin Dashboard (`/dashboard/super-admin`)
- **Platform Overview:** real-time counts (users, donors, requesters, open/matched/fulfilled requests, completed donations).
- **National Blood Banks:** full directory with filters, pagination, stats.
- **Blood Camps:** verification table (status, verified flag, registrations, actions — verify/unverify/cancel).

### Homepage (`/`)
- Hero, metrics carousel, services, directory/network teaser.
- Navigation (`useHomeNav`) for role-aware routing awareness.
- Privacy/terms links (`/privacy`, `/terms`).

---

## Architecture

```
Users / Roles
        ↓
React 18 SPA (Vite + React Router DOM)
        ↓  HTTPS + JWT (Supabase Auth)
Supabase Auth + RPC + Edge Functions
        ↓
PostgreSQL (hosted) + Row-Level Security (RLS)
        ↓
Static JSON dataset (blood bank directory)
        ↓
Python enrichment / geocoding pipeline (scripts/)
```

**Key principles:**
- **Client is not the security boundary.** All authorization lives in PostgreSQL RLS and `SECURITY DEFINER` RPCs (e.g., `create_pledge`, pledge email validation, match response, donation outcome). Client checks exist only for UX.
- **SERVER-DEFINER authorization:** Operations that must enforce server-derived identity (donation outcome, match response, camp verification, pledge creation) use `SECURITY DEFINER` RPCs or database-level triggers/functions (`camp_verified_immutable_organizer`, `respond_to_match_fix`, etc.).
- **Role-based access control (RBAC):** enforced at database policy level (`users` role model with protected system columns and self-escalation protection via `fix_users_role_self_escalation.sql`).
- **Protected system-managed fields:** `created_at`, `updated_at`, `email`, and role columns protected via `users_protect_system_columns.sql`, `donor_profiles_protect_system_columns.sql`, and `handle_new_user_harden.sql`.
- **No custom backend server:** All backend logic is Supabase (PostgreSQL + Auth + Edge Functions + RPC). The frontend is a static SPA.

---

## Tech Stack (Verified from `package.json`)

| Layer | Technology / Version | Notes |
|---|---|---|
| **Frontend framework** | React 18.3.1 | JSX, hooks, Context API |
| **Build tool** | Vite 5.3.4 | `npm run dev`, `npm run build` |
| **Router** | react-router-dom 6.26.0 | BrowserRouter, ProtectedRoute |
| **Styling** | Tailwind CSS 3.4.6 + PostCSS + Autoprefixer | CSS custom properties (light/dark themes) |
| **Forms / validation** | react-hook-form 7.52 + Zod 3.23 + @hookform/resolvers | Multi-step pledge, registration |
| **State / context** | React Context (Auth, Theme, Toast) | No external state library |
| **Backend / DB** | Supabase JS 2.45.0 | Auth, RLS, RPC, Edge Functions |
| **Geography / data** | d3-geo 3.1.1 | India geo visualization (optional features) |
| **Testing / QA** | @playwright/test 1.63.0 | Installed; QA harness in `qa8-temp/` (not CI) |

---

## Database Entities (Key Tables — Derived from Migrations)

| Table | Purpose | Notable Security / Features |
|---|---|---|
| `users` | Auth identities + role model | Protected system columns; RLS; role self-escalation blocked; `handle_new_user_harden` applied |
| `donor_profiles` | Donor profile data | RLS; protected fields; profile injection protection |
| `requests` | Blood request records | RLS; requester visibility rules (`fix_requester_donor_visibility`) |
| `matches` | Donor-request matches | Match response state machine (`fix_match_response_state`) |
| `donations` | Donation outcomes | Authorization fix (`fix_donation_outcome_authorization`); unique constraint fix |
| `pledges` | Public pledge records | RLS (public insert/read, no update/delete); certificate sequence; `create_pledge` RPC |
| `blood_camps` | Camp listings | Owner-organizer enforcement (`blood_camps_owner_organizer`); status machine (`camp_status_machine`); verification (`camp_verification_super_admin`); registration rules (`camp_registration_rules`) |
| `camp_registrations` | Camp sign-ups | Donor-only registration behavior; count tracking |
| `blood_banks` (dataset / directory) | Facility directory | Static JSON dataset (4,615 records); filter/search via frontend |

**Core security boundary:** PostgreSQL RLS policies apply to every table. Client-side checks (`ProtectedRoute`, role checks in components) only control UI rendering; they do not authorize data access.

---

## Security Model (Verified via Migrations)

- **Supabase Auth:** JWT-based session with token refresh; `auth.autoRefreshToken`, `persistSession`, `detectSessionInUrl`.
- **Role-based access:** `users.role` (`donor` / `requester` / `organizer` / `super_admin`). Self-escalation blocked (`fix_users_role_self_escalation.sql`).
- **RLS policies:** Enabled on `pledges`, `users`, `donor_profiles`, `requests`, `matches`, `donations`, `blood_camps`, `camp_registrations`.
- **SECURITY DEFINER RPCs:** `create_pledge` (atomic insert with server-generated cert number and token), `validate_email_token` (atomic consumption), `respond_to_match` / donation outcome fixes.
- **Triggers / immutable rules:** `trg_camp_verified_immutable_organizer`, `camp_status_machine`, `camp_verified_immutable_organizer`.
- **Public anon key:** `VITE_SUPABASE_ANON_KEY` is expected frontend configuration (safe — it only reaches RLS-protected endpoints; service-role secrets must remain server-side and never be exposed to browser).
- **Corrective security migrations (APPLIED — verified in `supabase/migrations/`):**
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
  - `20260917_security_definer_grants.sql`
  - `fix_users_rls_role_protection.sql`
  - `fix_donation_outcome_authorization.sql`
  - `fix_donation_outcome_unique_constraint.sql`
  - `fix_donor_profile_protected_fields.sql`
  - `fix_match_response_state.sql`
  - `fix_requester_donor_visibility.sql`
  - `fix_signup_role_and_profile_injection.sql`
  - `fix_users_role_self_escalation.sql`
  - `remediate_pledge_01_drop_public_select.sql`
  - `remediate_pledge_02_protections.sql`
- **DRAFT / NOT DEPLOYED (must not be claimed as applied):**
  - `DRAFT_01_certificate_privacy.sql`
  - `DRAFT_02_pledge_security_FINAL.sql`
  - Any `.temp/` files or uncommitted migration drafts.

---

## Blood Bank Data Pipeline (`scripts/` + `data/` + `public/data/`)

The directory dataset is **not** a live government API feed. It is derived from the e-RaktKosh-derived dataset and processed through a Python pipeline:

- `scripts/build-blood-banks-json.py` — builds `public/data/blood_banks.json` from cleaned CSV sources.
- `scripts/enrich_blood_banks.py` — enriches records (categories, components, metadata).
- `scripts/geocode_blood_banks.py` — geocodes locations.
- `scripts/merge_missing_states.py` — merges state-level gaps.
- `scripts/inspect_legacy.py` — legacy data inspection.
- `scripts/seed/` — seed files (e.g., `seed_blood_banks.csv`, `seed_blood_banks.sql`).
- `data/raw/` — cleaned source CSVs (`blood_center_directory_cleaned-Blood Center Directory.csv`, `blood_center_directory_cleaned-Source Data.csv`).
- `public/data/blood_banks.json` — 4,615 records served to frontend (static).

**Future direction (supported by project documentation and architecture):** expand from facility listings toward actual blood-unit/component availability data, with automated / daily updates and improved freshness. **Not yet implemented.**

---

## Project Structure (Actual from Repository)

```
.
├── src/
│   ├── App.jsx                 # Routes (BrowserRouter, ProtectedRoute, role-gated)
│   ├── lib/
│   │   └── supabaseClient.js   # Supabase client from VITE_SUPABASE_URL / ANON_KEY
│   ├── context/
│   │   ├── AuthContext.jsx     # Auth state, role, session
│   │   ├── ThemeContext.jsx    # Light/dark theme
│   │   └── ToastContext.jsx    # Toast notifications
│   ├── components/
│   │   ├── auth/               # ProtectedRoute, DonorRegistrationForm, RequesterRegistrationForm
│   │   ├── common/             # SkipToContent, ToastContainer, BackToTop, PrivacyNotice, Navbar, Modal, Badge, Button, Input, Select, Spinner, SkeletonLoader, EmptyState, ErrorBoundary, CopyButton, Callout, Card, ProfileEditModal
│   │   ├── homepage/           # Hero, HeroMetricsCarousel, ServicesSection, ServicesTabs, FAQSection, TrustSection, FinalCTA, NetworkSection, BloodCompatibility, HomeFooter, HomeNav, useHomeNav
│   │   └── pledge/             # PledgeForm, PledgeFormMultiStep, CertificatePage
│   ├── pages/
│   │   ├── HomePage.jsx
│   │   ├── LoginPage.jsx
│   │   ├── RegisterPage.jsx
│   │   ├── PledgePage.jsx
│   │   ├── BloodCampsPage.jsx
│   │   ├── BloodBankDirectoryPage.jsx   # /directory (public)
│   │   ├── PrivacyPage.jsx
│   │   ├── TermsPage.jsx
│   │   ├── StyleGuide.jsx
│   │   └── dashboard/
│   │       ├── DonorDashboardPage.jsx
│   │       ├── RequesterDashboardPage.jsx
│   │       ├── OrganizerDashboardPage.jsx
│   │       └── SuperAdminDashboardPage.jsx
│   ├── utils/                  # ageCalculator, bloodGroups, cities, indianStatesDistricts, reliability
│   └── data/                   # indiaStatesGeo.js
├── supabase/
│   ├── migrations/             # SQL migrations (25 files; see Security section)
│   └── functions/
│       └── send-pledge-certificate/
│           └── index.ts        # Deno Edge Function: token-validated email
├── public/
│   └── data/
│       └── blood_banks.json    # 4,615 facility records (static dataset)
├── data/
│   └── raw/                    # Source CSVs
├── scripts/                    # Python data pipeline + seed
├── package.json                # React 18 + Vite + Tailwind + Supabase
└── README.md                   # This file
```

---

## Routes (Verified from `src/App.jsx`)

| Route | Protection | Description |
|---|---|---|
| `/` | Public | HomePage (hero, metrics, directory teaser, services) |
| `/login` | Public | LoginPage (Supabase Auth) |
| `/register` | Public | RegisterPage (donor / requester split forms) |
| `/pledge` | Public | PledgePage (multi-step public pledge) |
| `/pledge/certificate/:certificateNumber` | Public | CertificatePage (verified pledge display) |
| `/privacy` | Public | PrivacyPage |
| `/terms` | Public | TermsPage |
| `/blood-camps` | Public | BloodCampsPage (discover camps) |
| `/directory` | Public | BloodBankDirectoryPage (directory search/filter) |
| `/style-guide` | Public | StyleGuide (design system reference) |
| `/dashboard/donor` | `role="donor"` | DonorDashboardPage |
| `/dashboard/requester` | `role="requester"` | RequesterDashboardPage |
| `/dashboard/super-admin` | `role="super_admin"` | SuperAdminDashboardPage |
| `/dashboard/organizer` | Auth required | OrganizerDashboardPage (any authenticated user) |
| `*` | — | Redirect to `/` |

---

## Local Development

### Requirements
- Node.js v18+
- npm (or equivalent)
- A Supabase project with Auth + PostgreSQL (free tier sufficient)

### Installation

```bash
git clone <repository-url>
cd lifelink-app
npm install
```

### Environment Variables (`.env` — do NOT commit secrets)

| Variable | Required | Purpose | Exposure |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Yes | Supabase project URL | Frontend-safe (anon-key pair is public by design for Supabase Auth) |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anon / publishable key | Frontend-safe (public-facing; RLS protects data) |

> **Server-only secrets** (must never appear in `.env` for frontend builds): Supabase `service_role` key, email SMTP credentials for edge functions, any database admin credentials. The `send-pledge-certificate` edge function uses server-side token validation; it does not receive secrets from the client.

### Running

```bash
npm run dev     # Vite dev server (default localhost:5173)
npm run build   # Production static build → dist/
npm run preview # Preview production build locally
```

---

## Testing & QA (Documented in Project Artifacts)

The project has undergone substantial manual and security-focused QA. Verified areas include:

| Area | Status | Notes |
|---|---|---|
| Authentication / routing | PASS / VERIFIED | ProtectedRoute, role guards, session handling |
| Request creation & visibility | PASS / VERIFIED | RLS, requester-donor visibility rules |
| Blood matching (group + location + reliability) | PASS / VERIFIED | Match creation, response, state machine |
| Match response & donation outcome | PASS / VERIFIED | `respond_to_match_fix`, `fix_donation_outcome_authorization` |
| RLS / RPC authorization | PASS / VERIFIED | SECURITY DEFINER grants applied; draft migrations not claimed |
| Blood Camps (creation, registration, verification, cancel) | PASS / VERIFIED | Status machine, verification rules, registration rules |
| Dashboards (donor, requester, organizer, super-admin) | PASS / VERIFIED | Real-time metrics, directory search/filter |
| Directory / search / filter / pagination | PASS / VERIFIED | State/city/component filters, pagination |
| Homepage / navigation / accessibility | PASS / VERIFIED | SkipToContent, theme, back-to-top |
| Pledge (form, cert, email token, RLS) | PASS / VERIFIED | Token consumption, server-derived email/name |
| Security / hardening migrations | APPLIED | All listed corrective migrations deployed; drafts clearly separated |
| Legal pages (privacy, terms) | PASS / VERIFIED | `/privacy`, `/terms` |

**Not executed / blocked / requires live session:**
- Concurrent multi-user stress tests (require live authenticated sessions across roles).
- Full end-to-end donation-flow with real-time donor notification and external SMS/email delivery (depends on live Supabase project configuration and external email provider).
- Automated CI test pipeline (`@playwright/test` is installed; QA harness in `qa8-temp/` is a local test runner, not a CI pipeline — no `playwright.config.*` or CI workflow in repo root).
- CAPTCHA / rate-limiting: not configured (mentioned as potential future hardening).

---

## Current Status (Verified in Source)

- [x] React 18 SPA with Vite, Tailwind, React Router
- [x] Supabase Auth (email/password) with role model (`donor`, `requester`, `organizer`, `super_admin`)
- [x] RLS policies + SECURITY DEFINER RPCs across core tables
- [x] Role-based dashboards (donor, requester, organizer, super-admin)
- [x] Blood request creation + lifecycle + outcome recording
- [x] Blood matching with compatibility, location, reliability ranking
- [x] Donor response + donation outcome updates
- [x] Blood bank directory (4,615 facilities; filter/search/pagination at `/directory`)
- [x] Blood camps (discovery, organizer management, super-admin verification, registration counts)
- [x] Public pledge form + server-generated certificates + one-time email tokens
- [x] Homepage with metrics, navigation, privacy/terms pages
- [x] Security hardening migrations applied (users, profiles, requests, matches, donations, camps, pledges, security definer grants)
- [x] QA reports (pledge security, super-admin audit, public pledge certificate)
- [x] Favicon, design system reference (`/style-guide`), theme support
- [ ] Real-time blood-unit inventory integration
- [ ] Automated daily data update pipeline (dataset refresh)
- [ ] Production deployment configuration (not present in repo)
- [ ] Sitemap / robots.txt (not configured)
- [ ] Analytics / event tracking (not configured)

---

## e-RaktKosh Blood Stock Connector & Daily Refresh

LifeLink includes an automated, production-safe daily stock ingestion pipeline connecting national e-RaktKosh stock figures to Supabase `blood_stock_import_staging`.

- **Pipeline Architecture:** Scrape (`scripts/scrape_eraktkosh.py`) → Safety Guard Validation (`scripts/validate_stock.py`) → Staging Import (`scripts/import_staging.py`) → Post-Import Verification (`scripts/verify_staging.py`).
- **Safety Guard:** Enforces strict validation thresholds (>= 30 states, >= 3,000 banks, >= 75,000 stock rows, max 20% drop from live DB). Destructive staging replacement is **aborted** if validation fails, keeping existing stock data 100% untouched.
- **Daily Automation:** Scheduled via GitHub Actions (`.github/workflows/daily-stock-refresh.yml`) daily at 03:30 AM IST (22:00 UTC). Supports manual testing via `workflow_dispatch`.
- **Run Monitoring:** Generates run records (`reports/latest_run.json`), outputs markdown summaries to `$GITHUB_STEP_SUMMARY`, and uploads workflow artifacts.
- **Full Documentation:** See [docs/ERAKTKOSH_STOCK_CONNECTOR.md](file:///d:/CEP/CEP/lifelink-app/docs/ERAKTKOSH_STOCK_CONNECTOR.md) for architecture details, validation thresholds, GitHub secrets, and recovery instructions.

---

## Known Limitations & Honest Disclosures

- **Directory ≠ Live Inventory:** The blood-bank directory lists facilities, categories, and component-capability flags. It does not provide real-time unit counts, component separation stock, or expiry data. Facility contact is required.
- **Dataset freshness:** The dataset is static (derived from cleaned CSV sources via `scripts/`). There is no automatic live feed from government APIs or real-time hospital inventory systems.
- **Matching is rule-based, not predictive:** Matches use blood-group compatibility, location, and reliability score — not machine-learning prediction. The term "AI matching" does not apply.
- **No external SMS / push notification pipeline confirmed:** The `send-pledge-certificate` edge function handles email; donor-requester notification through the match system relies on the platform's internal notifications (database + UI). External SMS delivery is not configured in the visible codebase.
- **No CAPTCHA or rate limiting currently configured:** Would be needed for public-facing pledge/registration endpoints at production scale.
- **No sitemap / robots.txt:** Not configured.
- **No analytics:** No Google Analytics, Plausible, or similar configured.
- **Deployment platform:** Not specified or configured in the repository (no `netlify.toml`, `vercel.json`, `Dockerfile`, or platform-specific config).
- **No automated CI pipeline:** Playwright is installed; QA harness is in `qa8-temp/` (local use only); no CI workflow or `playwright.config.*` in repo root.
- **Some security migrations are draft:** `DRAFT_01_certificate_privacy.sql` and `DRAFT_02_pledge_security_FINAL.sql` are present but **not** applied. Do not claim they are deployed.

---

## Roadmap (Supported by Project Direction)

Based on explicit architecture and documentation references:

1. **Richer blood-unit / component availability data** — move from facility directory to actual inventory data (requires data source agreement and pipeline update).
2. **Automated / daily data updates** — refresh dataset from source without manual script execution.
3. **Improved data freshness** — closer to real-time for directory entries.
4. **Further QA / security hardening** — concurrent multi-user tests, rate limiting, CAPTCHA evaluation.
5. **Premium homepage visual refinements** — visual polish (supported by design-system work and homepage component updates in recent commits).
6. **Live deployment configuration** — environment-specific CI/build deployment setup.

---

## CEP Project Context

- **Institution:** Pimpri Chinchwad University — Community Engineering Project (CEP).
- **Purpose:** Demonstrate full-stack web development, database security (RLS + SECURITY DEFINER), role-based access, data pipeline (Python + static dataset), quality assurance (manual + security audit), and professional documentation.
- **Team / members:** Not specified in repository documentation; contribution information not recorded.
- **Project name:** LifeLink (blood donation coordination platform).

---

## License

No `LICENSE` file exists in the repository. The project is a university CEP work; standard academic/non-commercial use applies unless explicitly licensed otherwise. If a license is added, reference it here.

---

## References & Verification

This README was written against the current repository state (`main`) using:

- `CLAUDE.md` (project instructions)
- `package.json` (tech stack verification)
- `src/App.jsx` (route verification)
- `src/lib/supabaseClient.js` (client config)
- `supabase/migrations/*.sql` (database schema, RLS, RPC, triggers; draft vs applied distinction verified)
- `supabase/functions/send-pledge-certificate/index.ts` (edge function verification)
- `src/pages/dashboard/*.jsx` (dashboard verification — super-admin workspace confirmed via direct inspection)
- `scripts/` (data pipeline verification)
- `data/raw/` (dataset provenance verification)
- `public/data/blood_banks.json` (directory record count verified: 4,615)
- Existing `README.md` (corrected, not blindly copied)
- Project QA artifacts (`PLEDGE_SECURITY_IMPLEMENTATION_REPORT.md`, `QA_SUPER_ADMIN_SECURITY_AUDIT.md`, etc.) for verified areas
- `git log --oneline --decorate -15` and `git status`

If this README conflicts with source code, **source code / database schema takes precedence.** Any unverified claims are explicitly marked as unknown / not configured.
