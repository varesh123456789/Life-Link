# LifeLink — Project Context

## About This Project
LifeLink is a national blood donation coordination platform built with **React 18 + Vite + Tailwind CSS**, backed by **Supabase** (PostgreSQL, Auth, RLS, RPCs, and Deno Edge Functions). It connects voluntary blood donors, emergency requesters, blood-camp organizers, and super-admins, and includes the **Karishma** AI coordination assistant and installable **PWA** support.

## Architecture Overview
See **README.md** for the full system overview, security boundary details, and pipeline documentation.

Stack:
- **Frontend**: React 18, Vite (dev port `3000`), React Router DOM v6, React Hook Form + Zod, Tailwind CSS
- **PWA**: `public/manifest.json`, `public/sw.js`, `public/icons/`, `src/hooks/usePwaInstall.js`, `src/registerServiceWorker.js`
- **Backend**: Supabase (PostgreSQL + RLS + `SECURITY DEFINER` RPCs + Auth)
- **Edge Functions**: Deno/TypeScript in `supabase/functions/` (`karishma-gateway`, `send-pledge-certificate`)
- **Data & Ingestion**: National blood bank directory (`public/data/blood_banks.json`, `data/raw/`) + automated daily National Blood Registry connector (`.github/workflows/daily-stock-refresh.yml`, `scripts/`)

## Key Directories
| Path | Purpose |
|------|---------|
| `src/pages/` | Public pages (`HomePage`, `BloodBankDirectoryPage`, `BloodCampsPage`, `PledgePage`, etc.) and `dashboard/` role pages |
| `src/components/` | `auth/`, `common/`, `homepage/`, `karishma/`, and `pledge/` UI modules |
| `src/context/` | React Context providers (`AuthContext`, `ThemeContext`, `ToastContext`, `LocationContext`) |
| `src/hooks/` | Custom React hooks (`usePwaInstall`) |
| `src/lib/` | `supabaseClient.js` initialization |
| `src/utils/` | `ageCalculator`, `bloodGroups`, `cities`, `indianStatesDistricts`, `reliability` |
| `supabase/migrations/` | `41` SQL migrations (core schema, RLS hardening, stock staging, Karishma RAG & cooldowns) |
| `supabase/functions/` | Deno Edge Functions (`karishma-gateway/`, `send-pledge-certificate/`) |
| `public/` | PWA `manifest.json`, `sw.js`, `icons/`, and `data/blood_banks.json` (`6,552` records) |
| `scripts/` | Python National Blood Registry ETL/connector, `seed/`, RAG ingestion (`ingest-rag-knowledge.mjs`), and PWA scripts |
| `tests/` | `e2e/`, `security/`, `karishma-advanced/`, and Python connector unit tests |
| `docs/` | Knowledge Dossier, connector spec, snapshots, and `ai-chatbot/` design docs |

## User Roles
- **`donor`** — manages availability, 90-day cooldown, match responses, and donation history (`/dashboard/donor`)
- **`requester`** — inspects regional stock, submits blood requisitions, and records donation outcomes (`/dashboard/requester`)
- **`organizer`** — creates and manages blood donation camps (`/dashboard/organizer`)
- **`super_admin`** — platform oversight, directory stats, and camp verification (`/dashboard/super-admin`)

## Frontend Routes (`src/App.jsx`)
- `/` → `HomePage`
- `/login` → `LoginPage`
- `/register` → `RegisterPage`
- `/pledge` → `PledgePage`
- `/pledge/certificate/:certificateNumber` → `CertificatePage`
- `/privacy` → `PrivacyPage`
- `/terms` → `TermsPage`
- `/directory` → `BloodBankDirectoryPage`
- `/blood-camps` → `BloodCampsPage`
- `/style-guide` → `StyleGuide`
- `/dashboard/donor` → `DonorDashboardPage` (`role="donor"`)
- `/dashboard/requester` → `RequesterDashboardPage` (`role="requester"`)
- `/dashboard/organizer` → `OrganizerDashboardPage` (any authenticated user)
- `/dashboard/super-admin` → `SuperAdminDashboardPage` (`role="super_admin"`)
- `*` → Redirect to `/`

*(Karishma AI assistant is mounted globally in `App.jsx` via `KarishmaFloatingButton` -> `KarishmaOrbOverlay`; `src/pages/ChatPage.jsx` is also present as a standalone page.)*

## Key Workflows
- **Karishma AI (`karishma-gateway`):** Orchestrates Gemini chat responses, RAG retrieval (`ai_sources`, `ai_knowledge_chunks`), provider cooldown tracking (`ai_provider_cooldowns`), live blood-bank/camp/stock tool queries, and validated route links.
- **Pledge / Certificate Flow:** `PledgeFormMultiStep.jsx` → `create_pledge` RPC → one-time token validation → `supabase/functions/send-pledge-certificate/index.ts` → `CertificatePage.jsx`.
- **Daily National Blood Registry Sync:** `.github/workflows/daily-stock-refresh.yml` runs `scrape_national_stock.py` → `validate_stock.py` → `import_staging.py` → `verify_staging.py` into `blood_stock_import_staging` and `stock_bank_mapping`.

## .env Variables (do NOT print values)
- Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Server / Scripts only: `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`

## UI & Frontend Design System
- Follow the workspace frontend/UI skills in `.agents/skills/` (`design-taste-frontend`, `high-end-visual-design`, `minimalist-ui`, `redesign-existing-projects`) for UI changes.
- Preserve LifeLink's medical editorial visual identity, accessible contrast, and reduced-motion support without generic AI tropes or layout bloat.

## Git Commit Guidelines
- NEVER add "Co-Authored-By: Claude Code <noreply@anthropic.com>" or any AI/Anthropic attribution trailers to commits.
- All commits must be authored and committed exclusively by the repository owner.
