# LifeLink — National Blood Donation & Stock Coordination Platform

> **LifeLink** is a web and mobile-ready (PWA) platform that helps patients, hospitals, blood donors, and camp organizers coordinate blood availability across India. It combines a verified directory of **6,552 blood banks**, **360,273+ daily-synced blood stock records**, real-time donor matching, blood donation camps, public pledge certificates, and **Karishma** (an AI coordination assistant).

**Live App:** [life-link-varesh123456789.vercel.app](https://life-link-varesh123456789.vercel.app)  
**Tech Stack:** React 18 · Vite · Tailwind CSS · Supabase (PostgreSQL + Auth + RLS + Edge Functions) · Python ETL · GitHub Actions

---

## 1. What Problem Does LifeLink Solve?

When a patient urgently needs blood, families and hospitals often waste critical time calling random numbers or searching outdated lists. LifeLink solves this with a **two-step coordination workflow**:

1. **Check Blood Banks First (Directory & Stock):** Search **6,552 verified blood banks** across **36 States & UTs** (`771` districts, `2,603` cities) with daily-updated stock counts (`360K+` records) and direct phone numbers.
2. **Escalate to Matched Donors:** If a blood bank does not have stock, a hospital or requester creates an emergency blood request. LifeLink matches compatible, available donors nearby based on blood group, location, 90-day medical cooldown, and reliability score.

> **Important Note on Stock Data:** Blood stock numbers are synced **once daily at 03:30 AM IST** from official National Blood Registry feeds—they are not live refrigerator sensors. Users are always advised to call the blood bank before traveling.

---

## 2. Key Features

### Public & Discovery Features
- **Interactive Homepage & India Map (`/`):** Live platform metrics (`6,552+` blood banks, `360K+` stock records, `36` States/UTs), an interactive SVG map of India built with `d3-geo` (click any state to zoom and filter facilities), blood compatibility guide, and FAQs.
- **National Blood Bank Directory (`/directory`):** Search and filter all `6,552` blood banks by state, city, facility type (Government, Charitable, Private), component capability, and pincode, joined with daily stock counts (`blood_stock_import_staging` + `stock_bank_mapping`).
- **Blood Donation Camps (`/blood-camps`):** Browse verified upcoming and past donation camps and register with one click (when signed in).
- **Blood Pledge & Certificates (`/pledge`):** Multi-step public pledge form (no login required) that generates an official certificate number on the server and sends a confirmation email via Resend. Public verification page at `/pledge/certificate/:certificateNumber`.
- **Karishma AI Assistant (Global Floating Button):** An AI assistant powered by Gemini, Groq, and OpenRouter with automatic failover, project knowledge search (RAG), and live database tools to look up blood banks, stock, and camps while following strict medical safety rules.
- **Installable PWA:** Works offline-friendly and can be installed on mobile and desktop home screens (`manifest.json` + service worker `sw.js`).

### Role-Based Dashboards
1. **Donor Dashboard (`/dashboard/donor`):**
   - Toggle live availability (`Active` / `Standby`).
   - Automatic **90-day cooldown tracker** based on last donation date.
   - Accept or decline incoming emergency match alerts.
   - View donation history, camp registrations, and **Reliability Score** (`0–100`, starts at `50`, `+10` per completed donation, `-15` per no-show).
2. **Requester Dashboard (`/dashboard/requester`):**
   - **Two-stage request flow:** First check regional blood bank stock and phone numbers; if unavailable, broadcast an emergency donor request.
   - Track live request status (`Awaiting Donor` → `Donor Standby` → `Collected / Complete`).
   - Donor phone numbers stay hidden until a donor accepts the match.
   - Confirm donation completion or mark no-show.
3. **Organizer Dashboard (`/dashboard/organizer`):**
   - Create and manage blood donation camps.
   - View registered donors and mark attendance (`Registered`, `Attended`, `No-Show`).
4. **Admin Dashboard (`/dashboard/admin`):**
   - Platform-wide counts (users, donors, requesters, requests, completed donations).
   - Verify, unverify, or cancel blood donation camps.
   - Browse the full national blood bank directory.

---

## 3. System Architecture

LifeLink uses a **serverless architecture**—there is no separate Express/Node backend server. The React frontend talks directly to Supabase, which handles authentication, database queries, security rules, and serverless Edge Functions.

```text
+-------------------------------------------------------------------+
|                        Frontend (React + PWA)                     |
|  React 18 · Vite · Tailwind CSS · React Router · d3-geo · Leaflet |
+---------------------------------+---------------------------------+
                                  | HTTPS + JWT Token
                                  v
+-------------------------------------------------------------------+
|                   Supabase Backend (Serverless)                   |
|                                                                   |
|  1. Supabase Auth       -> Email/Password login & JWT sessions    |
|  2. PostgreSQL + RLS    -> Database tables & row-level security   |
|  3. RPC Functions       -> Safe server-side actions               |
|                            (accept match, create pledge, etc.)    |
|  4. Deno Edge Functions ->                                        |
|     - karishma-gateway        (Gemini / Groq / OpenRouter + RAG)  |
|     - send-pledge-certificate (Email delivery via Resend API)     |
+---------------------------------+---------------------------------+
                                  ^
                                  | Daily Sync (03:30 AM IST)
+---------------------------------+---------------------------------+
|             Automated Python Stock Pipeline (GitHub Actions)      |
|   Scrape Registry -> Validate Safety Guards -> Atomic DB Update   |
+-------------------------------------------------------------------+
```

### How Security Works
- **Database-level security (RLS):** Every table in PostgreSQL uses Row-Level Security (RLS). Even if someone calls the API directly, they can only read or edit data allowed by their role.
- **No role self-escalation:** Users can register as `donor`, `requester`, or `organizer`. System columns (`role`, `created_at`, `reliability_score`) are protected by database triggers so users cannot promote themselves to `super_admin` (Admin).
- **Safe server functions (`SECURITY DEFINER` RPCs):** Sensitive actions—like accepting a match (`respond_to_match`), marking a donation outcome (`mark_donation_outcome`), creating a pledge (`create_pledge`), and promoting stock data (`promote_staging_buffer`)—run securely inside PostgreSQL functions with locking to prevent race conditions.

---

## 4. Tech Stack

| Layer | Technologies Used | Purpose |
|---|---|---|
| **Frontend** | React 18.3, Vite 5.3, React Router 6.26 | Fast single-page application (SPA) and routing |
| **Styling & Motion** | Tailwind CSS 3.4, Motion 14, CSS Variables | Responsive UI, light/dark themes, clean animations |
| **Forms & Validation** | React Hook Form 7.52, Zod 3.23 | Multi-step pledge and registration validation |
| **Maps & Geography** | `d3-geo` 3.1, Leaflet 1.9, React-Leaflet | Interactive India SVG map and geospatial views |
| **Backend & Database** | Supabase (`@supabase/supabase-js` 2.45), PostgreSQL | Auth, RLS security policies, RPCs, data storage |
| **Serverless Functions** | Supabase Edge Functions (Deno / TypeScript) | AI gateway (`karishma-gateway`) and email sender |
| **AI & RAG** | Gemini (`gemini-embedding-001` + Chat), Groq, OpenRouter | Multi-LLM failover + 768-dim vector knowledge search |
| **Email Service** | Resend API | Sends pledge confirmation emails securely |
| **Data & Automation** | Python 3.11+, GitHub Actions | Geocoding, CSV enrichment, daily stock sync pipeline |
| **Testing** | Vitest, Playwright, Python `unittest`, Deno Test | Unit, E2E, security RLS, AI, and ETL tests |

---

## 5. Pages & Routes

| Route | Access | What It Does |
|---|---|---|
| `/` | Public | Homepage with live stats, interactive India map, services, and FAQs |
| `/directory` | Public | Searchable directory of 6,552 blood banks + daily synced stock |
| `/blood-camps` | Public | Browse and register for verified blood donation camps |
| `/pledge` | Public | Multi-step blood donation pledge form |
| `/pledge/certificate/:certificateNumber` | Public | Verify and view a donor pledge certificate |
| `/login` & `/register` | Public | Login and registration (Donor / Requester) |
| `/privacy` & `/terms` | Public | Privacy policy and terms of service |
| `/dashboard/donor` | Donor only | Availability toggle, 90-day cooldown, match alerts, history |
| `/dashboard/requester` | Requester only | Stock check, create emergency requests, confirm donations |
| `/dashboard/organizer` | Logged-in users | Create camps and track donor attendance |
| `/dashboard/admin` | Admin only | Platform stats, camp verification, full directory view |

---

## 6. Database Overview

| Table | What It Stores |
|---|---|
| `users` | User accounts, names, cities, and roles (`donor`, `requester`, `organizer`, `super_admin` for Admin) |
| `donor_profiles` | Donor blood group, availability status, last donation date, reliability score |
| `requests` | Emergency blood requests (blood group, units, urgency, destination hospital, status) |
| `matches` | Links compatible donors to requests (`pending`, `accepted`, `declined`) |
| `donations` | Verified donation records (`completed` or `no_show`) |
| `blood_banks` | 6,552 verified blood bank records with coordinates (`lat`, `lng`) and contact info |
| `blood_stock_import_staging` | 360,273+ daily-synced blood unit availability records |
| `stock_bank_mapping` | Links external registry bank IDs to LifeLink `blood_banks` IDs |
| `blood_camps` & `camp_registrations` | Donation camp listings and donor sign-ups |
| `pledges` | Public pledge records and server-generated certificate numbers |
| `ai_sources`, `ai_knowledge_chunks`, `ai_provider_cooldowns` | Karishma AI knowledge vectors and LLM rate-limit cooldown tracking |

---

## 7. Daily Stock Sync Pipeline (`03:30 AM IST`)

GitHub Actions (`.github/workflows/daily-stock-refresh.yml`) runs a Python pipeline every day at **03:30 AM IST**:

1. **Scrape:** `scripts/scrape_national_stock.py` fetches national blood stock data.
2. **Validate (Safety Guard):** `scripts/validate_stock.py` checks that the new data is healthy (at least 30 states, 3,000 banks, 75,000 rows, and no sudden >20% drop). If validation fails, the update aborts safely so live data is never wiped.
3. **Atomic Swap:** `scripts/import_staging.py` loads data into a shadow buffer (`blood_stock_staging_buffer`) and swaps it cleanly into `blood_stock_import_staging` using `promote_staging_buffer()`.
4. **Verify:** `scripts/verify_staging.py` confirms the live counts after import.

---

## 8. Project Folder Structure

```text
lifelink-app/
├── .github/workflows/          # Daily stock refresh automation (03:30 AM IST)
├── data/                       # Raw and cleaned source CSV datasets
├── docs/                       # Architecture docs, RAG dossier, stock connector guide
├── public/
│   ├── data/blood_banks.json   # 6,552 blood bank records with GPS coordinates
│   ├── icons/                  # PWA icons & favicons
│   ├── manifest.json           # PWA configuration
│   └── sw.js                   # Service worker
├── scripts/                    # Python stock pipeline, geocoding, RAG ingestion, PWA tools
├── src/
│   ├── components/
│   │   ├── auth/               # ProtectedRoute & registration forms
│   │   ├── common/             # Navbar, Modal, Button, Badge, Toast, etc.
│   │   ├── homepage/           # Hero, Metrics, Interactive India Map, Services, FAQ
│   │   ├── karishma/           # Floating AI chat button, orb overlay, markdown renderer
│   │   └── pledge/             # Multi-step pledge form & certificate view
│   ├── context/                # AuthContext, ThemeContext, ToastContext, LocationContext
│   ├── data/                   # India states & neighbor country SVG map geometry
│   ├── hooks/                  # usePwaInstall
│   ├── lib/                    # supabaseClient.js
│   ├── pages/                  # Public pages & role-based dashboards
│   └── utils/                  # Blood groups, cities, states, age & reliability helpers
├── supabase/
│   ├── functions/              # Edge Functions: karishma-gateway, send-pledge-certificate
│   └── migrations/             # SQL schema, RLS policies, triggers, and RPCs
├── tests/                      # Vitest, Playwright E2E, security, AI, and Python tests
├── package.json                # Dependencies & npm scripts
└── vite.config.js              # Vite config (port 3000)
```

---

## 9. Running Locally

### Prerequisites
- **Node.js** `v18+` and `npm`
- A **Supabase** project (with Auth, PostgreSQL migrations, and Edge Functions configured)
- *(Optional)* **Python 3.11+** for running the stock ETL scripts

### Setup & Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables in .env
#    VITE_SUPABASE_URL=your_supabase_url
#    VITE_SUPABASE_ANON_KEY=your_supabase_anon_key

# 3. Start development server (runs at http://localhost:3000)
npm run dev

# 4. Build for production
npm run build
```

### Key Test Commands

```bash
# Production bundle check
npm run build

# PostgreSQL RLS & security tests
node tests/security/postgres_security_remediation.test.mjs

# Playwright end-to-end tests
npx playwright test

# Python stock pipeline tests
python -m unittest tests/test_api_connector.py tests/test_safety_guard.py tests/test_import_staging.py tests/test_verify_staging_fix.py

# PWA verification
node scripts/test-pwa.cjs
```

---

## 10. Current Scope & Honest Limitations (Good for Q&A)

- **Daily Stock Sync vs. Live Sensors:** Stock updates once daily at `03:30 AM IST`. Real-time shelf levels change continuously, so calling the blood bank is always required.
- **Deterministic Matching:** Donor matching uses rule-based compatibility, location, 90-day cooldown, and reliability scores rather than predictive ML.
- **Notifications:** Pledge certificates are emailed via Resend; emergency match coordination currently happens inside the app dashboards rather than external SMS gateways.
