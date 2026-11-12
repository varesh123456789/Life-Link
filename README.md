# LifeLink

**National Blood Donation & Emergency Coordination Platform** — connecting voluntary donors, emergency requesters, blood-camp organizers, and verified blood banks across India.

`React 18` · `Vite` · `Tailwind CSS` · `Supabase (Auth · PostgreSQL RLS · Edge Functions)` · `PWA`

---

## What It Does

- **Blood Bank Directory (`/directory`)** — Search and filter `4,615` licensed blood banks across India by state, city, district, category, and component availability, backed by daily-synchronized National Blood Registry stock data.
- **Emergency Requests & Donor Matching** — Requesters submit urgent blood requisitions; compatible donors are matched by blood group and location, with a 90-day donation cooldown tracker and reliability scoring.
- **Role-Based Dashboards** — Dedicated portals for `donor`, `requester`, `organizer`, and `super_admin` workflows enforced via Supabase Row-Level Security (RLS).
- **Blood Camps & Pledge Certificates** — Public camp listings (`/blood-camps`), organizer management, and multi-step public blood donation pledges (`/pledge`) with emailed, verifiable certificate URLs (`/pledge/certificate/:certificateNumber`).
- **Karishma AI Assistant** — Built-in assistant (`karishma-gateway` Edge Function) grounded with RAG search and live directory/camp/stock queries, with strict medical safety guardrails.
- **Installable PWA** — Web App Manifest, adaptive icons, and service worker support for desktop and mobile installation.

---

## Architecture

```text
React 18 SPA + PWA (Vite · React Router · Tailwind CSS)
        │
        ▼  HTTPS + JWT
Supabase Backend (PostgreSQL · RLS · SECURITY DEFINER RPCs)
   ├── karishma-gateway        (Gemini LLM + RAG + DB tools)
   └── send-pledge-certificate (Token-validated email delivery)
        ▲
        │
Daily Stock Sync (.github/workflows/daily-stock-refresh.yml · 03:30 AM IST)
```

Security boundaries live in PostgreSQL (RLS policies, triggers, and `SECURITY DEFINER` RPCs). Service keys (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`) stay strictly server-side in Edge Functions and CI.

---

## Quick Start

### Prerequisites
- **Node.js 18+** and **npm**
- A **Supabase** project (Auth, PostgreSQL with `supabase/migrations/`, and Edge Functions)
- *(Optional)* **Python 3** for running stock ETL/validation scripts and **Deno** for Edge Function development

### Setup & Run

```bash
git clone https://github.com/varesh123456789/Life-Link.git
cd Life-Link
npm install
```

Create a `.env` file in the project root:

```env
# Required for the frontend
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-supabase-anon-key>

# Server-side only (Edge Functions, RAG ingestion & stock sync scripts)
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
GEMINI_API_KEY=<your-gemini-api-key>
```

Start the app:

```bash
npm run dev      # Dev server at http://localhost:3000
npm run build    # Production bundle -> dist/
npm run preview  # Preview production build
```

---

## Project Layout

```text
├── .github/workflows/   # Automated daily National Blood Registry stock sync (03:30 AM IST)
├── src/                 # React app (pages, components, Auth/Theme/Toast contexts, PWA setup)
├── public/              # Static assets, PWA manifest/sw.js, icons, data/blood_banks.json
├── supabase/
│   ├── migrations/      # PostgreSQL schema, RLS policies, RPCs, and RAG tables
│   └── functions/       # Edge Functions (karishma-gateway, send-pledge-certificate)
├── scripts/             # Stock scraper/validator/importer, RAG ingestion, PWA helpers
├── tests/               # Playwright E2E, RLS security, Karishma evals & Python unit tests
└── docs/                # System knowledge dossier & stock connector documentation
```

---

## Automation, Testing & Docs

- **Daily Stock Pipeline:** Runs at `03:30 AM IST` (`22:00 UTC`) via [`.github/workflows/daily-stock-refresh.yml`](.github/workflows/daily-stock-refresh.yml) (`scrape_national_stock.py` → `validate_stock.py` → `import_staging.py` → `verify_staging.py`), aborting automatically if validation thresholds fail. See [`docs/NATIONAL_STOCK_CONNECTOR.md`](docs/NATIONAL_STOCK_CONNECTOR.md).
- **Tests:**
  - `python -m unittest tests/test_api_connector.py tests/test_verify_staging_fix.py` — stock connector & verifier unit tests
  - `tests/e2e/`, `tests/security/`, `tests/karishma-advanced/`, and Edge Function tests under `supabase/functions/`
- **Further Reading:** [`docs/LifeLink_Project_Knowledge_Dossier.md`](docs/LifeLink_Project_Knowledge_Dossier.md) · [`CLAUDE.md`](CLAUDE.md)

---

## Disclaimer & Context

LifeLink is a coordination and informational directory tool — **not** a blood bank or medical provider. Blood stock figures refresh once daily and do not reflect live refrigerator telemetry; always call the blood bank directly to verify availability and rely on hospital crossmatching before any transfusion.

Built as a **Community Engineering Project (CEP)** at **Pimpri Chinchwad University**.
