# LIFE-LINK
## National Blood Donation & Coordination Platform

**Subtitle:** Complete Project Knowledge Dossier  
**Technical, Functional, Architectural & Implementation Reference**  
**Date:** October 2026  
**Document Purpose:** To serve as a comprehensive technical, functional, and architectural reference for the Life-Link project. Designed to be imported into NotebookLM to generate presentations and query project information.

---

## SECTION 1 — PROJECT OVERVIEW

**Non-Technical Summary:**  
Life-Link is a national platform that connects blood donors, blood requesters, and blood banks. It provides a live directory of blood banks and their real-time stock availability, enables users to request blood or pledge donations, and helps organizers register and manage blood donation camps.

**Technical Summary:**  
Life-Link is a single-page React application (SPA) built with Vite and Tailwind CSS. The backend relies on Supabase for PostgreSQL database services, Authentication, and Row Level Security (RLS). Real-time blood stock data is ingested from external sources via a Python scraper (Playwright/REST APIs), which updates staging tables, maps external IDs to internal entities, and atomically promotes data into live views for frontend consumption.

---

## SECTION 2 — PROBLEM STATEMENT

- **Difficulty Locating Blood Availability:** Patients and hospitals struggle to find current blood stock across fragmented facilities.
- **Fragmentation of Information:** Information about blood banks is scattered and often outdated.
- **Donor/Requester Coordination:** A lack of structured systems to safely connect requesters with willing donors.
- **Donation Camp Coordination:** Organizers need a unified way to list and manage blood donation camps and track attendance.

---

## SECTION 3 — SOLUTION

Life-Link addresses these problems through:
- **Blood Bank Directory & Live Stock:** A unified directory of blood banks integrated with a scraper-based pipeline to show real-time unit availability by blood group.
- **Donor/Requester Workflows:** Role-based dashboards for users to manage their profiles, requests, and matches securely.
- **Pledging & Certificates:** A public flow for individuals to pledge blood donation and receive a verifiable certificate (e.g., `/pledge/certificate/:certificateNumber`).
- **Blood Camps:** Workflows for organizers to create camps, get them verified by Super Admins, and list them publicly.

---

## SECTION 4 — USERS AND ROLES

| Role | Purpose | Dashboard | Permissions / Workflows |
|------|---------|-----------|-------------------------|
| **Donor** | Willingly donates blood | `/dashboard/donor` | Can pledge, respond to matches, view history. Restricted from requester actions. |
| **Requester** | Requests blood for patients | `/dashboard/requester` | Can create blood requests and view matches. |
| **Organizer** | Organizes blood donation camps | `/dashboard/organizer` | Can register camps, view registrations, manage camp lifecycle. |
| **Super Admin** | System administrator | `/dashboard/super-admin` | Verifies camps, manages users, has broad system oversight. |

---

## SECTION 5 — COMPLETE FEATURE INVENTORY

| Feature | Description | User/Roles | Status | Main Files/Routes | Data Source |
|---------|-------------|------------|--------|-------------------|-------------|
| **Homepage** | Landing page with Hero and Services | Public | Implemented | `/`, `HomePage.jsx`, `ServicesTabs.jsx` | Static / Local state |
| **Blood Bank Directory** | Lists banks with live stock | Public | Implemented | `/directory`, `BloodBankDirectoryPage.jsx` | `blood_banks`, `blood_stock_import_staging` |
| **Blood Camps Listing** | Public listing of verified camps | Public | Implemented | `/blood-camps`, `BloodCampsPage.jsx` | `blood_camps` table |
| **Blood Pledge** | Public form to pledge donation | Public | Implemented | `/pledge`, `PledgePage.jsx` | `pledges` table |
| **Certificates** | Verifiable pledge certificates | Public | Implemented | `/pledge/certificate/:certNum` | `pledges` via RPC |
| **Authentication** | Sign up, Log in, Role selection | All users | Implemented | `/login`, `/register`, `AuthContext.jsx` | Supabase Auth |
| **Donor Dashboard** | Manage donor profile and matches | Donor | Implemented | `/dashboard/donor` | `donor_profiles`, `matches` |
| **Requester Dashboard** | Manage blood requests | Requester | Implemented | `/dashboard/requester` | `blood_requests` |
| **Organizer Dashboard** | Register & manage camps | Organizer | Implemented | `/dashboard/organizer` | `blood_camps` |
| **Super Admin Dashboard** | Verify camps | Super Admin | Implemented | `/dashboard/super-admin` | `blood_camps` |

---

## SECTION 6 — COMPLETE ROUTE MAP

| Route | Purpose | Access | Component | Important Behavior |
|-------|---------|--------|-----------|--------------------|
| `/` | Homepage | Public | `HomePage` | Displays Hero, Services Tabs. |
| `/login` | Authentication | Public | `LoginPage` | Standard Supabase login. |
| `/register` | User Registration | Public | `RegisterPage` | Role selection injected into `users` table. |
| `/pledge` | Blood donation pledge | Public | `PledgePage` | Generates pledge & cert number. |
| `/pledge/certificate/:certificateNumber` | Certificate View | Public | `CertificatePage` | Verifies and displays pledge certificates. |
| `/privacy` | Privacy Policy | Public | `PrivacyPage` | Static content. |
| `/terms` | Terms of Service | Public | `TermsPage` | Static content. |
| `/directory` | Blood Bank Directory | Public | `BloodBankDirectoryPage` | Shows mapped real-time blood stock. |
| `/blood-camps` | Blood Camps Directory | Public | `BloodCampsPage` | Shows verified camps. |
| `/dashboard/donor` | Donor Management | `donor` | `DonorDashboardPage` | Protected by `ProtectedRoute`. |
| `/dashboard/requester` | Requester Management | `requester` | `RequesterDashboardPage` | Protected by `ProtectedRoute`. |
| `/dashboard/organizer` | Camp Management | `organizer` | `OrganizerDashboardPage` | Protected by `ProtectedRoute`. |
| `/dashboard/super-admin` | System Admin | `super_admin` | `SuperAdminDashboardPage` | Protected by `ProtectedRoute`. |

---

## SECTION 7 — TECH STACK

**Frontend:**
- **React & Vite:** Fast build tooling and component-based UI (`package.json`).
- **Tailwind CSS:** Utility-first styling.
- **React Router DOM:** Client-side routing.
- **Zod & React Hook Form:** Schema validation and form management.

**Backend:**
- **Supabase (PostgreSQL):** Primary database.
- **Supabase Auth:** User identity and session management.
- **Row Level Security (RLS):** Database-level security to enforce role boundaries.

**Automation & Data:**
- **Python:** Scripts for scraping and API ingestion (e.g., `scripts/scrape_eraktkosh.py`).
- **GitHub Actions:** CI/CD and cron jobs for stock ingestion.

---

## SECTION 8 — SYSTEM ARCHITECTURE

**User Flow Architecture:**
```
User -> React Frontend -> Supabase Auth -> PostgreSQL (RLS Protected)
```

**Blood Stock Data Pipeline Architecture:**
```
Official Blood Stock Source (e.g., e-RaktKosh)
          ↓
Scraper / API Connector (Python)
          ↓
Validation & Safety Checks (Minimum rows, threshold limits)
          ↓
Staging Buffer (blood_stock_staging_buffer)
          ↓
Atomic Promotion (blood_stock_import_staging)
          ↓
Mapping (stock_bank_mapping)
          ↓
Blood Bank Directory (Frontend via Supabase query)
```

---

## SECTION 9 — DATABASE

Important Tables (verified from migrations):
- **`users`:** Custom user table mapping to `auth.users`. Contains `role` and protects system columns.
- **`donor_profiles`:** Specific profiles for donors. Contains protected fields.
- **`blood_camps`:** Created by organizers, verified by super_admins. Contains states like `draft`, `verified`, `cancelled`.
- **`pledges`:** Stores public donation pledges and generated certificate numbers.
- **`blood_banks`:** The static master list of national blood banks.
- **`blood_stock_import_staging`:** The active table holding live scraped stock data.
- **`blood_stock_staging_buffer`:** The temporary table used during the atomic ingestion process.
- **`stock_bank_mapping`:** The junction table that safely maps external `source_bank_id` (from staging) to our internal `blood_bank_id`.

**RLS (Row Level Security):** Strict policies are enforced on all tables (e.g., `fix_users_role_self_escalation.sql`, `fix_donor_profile_protected_fields.sql`).

---

## SECTION 10 — AUTHENTICATION & AUTHORIZATION

- **Supabase Auth:** Handles JWT minting and email/password sign-in.
- **Role Assignment:** Users select roles during registration (`donor`, `requester`, `organizer`). A trigger sets up their profile. `super_admin` is manually granted.
- **Route Protection:** Handled via the `<ProtectedRoute>` component which checks the user context (`useAuth()`) and redirects unauthorized users.
- **RLS:** Postgres RLS policies ensure users cannot bypass the frontend to query data they don't own. Security definer functions are used for elevated tasks (e.g., pledge creation) without exposing table write access to public anon.

---

## SECTION 11 — BLOOD STOCK SYSTEM

The blood stock architecture guarantees high availability and zero downtime:
1. **Acquisition:** Python scripts scrape and ingest REST API data.
2. **Buffer:** Data is loaded into `blood_stock_staging_buffer`.
3. **Safety Checks:** Validation ensures the payload isn't malformed or disastrously small (minimum rows threshold).
4. **Promotion:** An atomic transaction renames the buffer to the live `blood_stock_import_staging` table.
5. **Rollback:** If failure occurs, the buffer is dropped and the previous staging table remains live.

---

## SECTION 12 — STOCK BANK MAPPING

Because the external source updates their address representations (thus generating new hashed `source_bank_id`s), Life-Link uses an advanced mapping architecture.

- `blood_banks` -> `stock_bank_mapping` -> `blood_stock_import_staging`
- **Verification Results:** A one-time production repair was successfully performed using a verified dry-run map (migration `20261001_repair_stock_bank_mapping.sql`).
- **Current Stats (Verified):**
  - **4,332** deterministic mappings established.
  - **0** duplicate `source_bank_id`s.
  - **0** duplicate `blood_bank_id`s.
  - Safdarjung mapping successfully yields **1,152** live units.

---

## SECTION 13 — BLOOD BANK DIRECTORY

The directory page (`/directory`) displays a listing of blood banks.
- **Metadata:** Fetched from `blood_banks`.
- **Live Stock:** Joined in real-time via `stock_bank_mapping` to `blood_stock_import_staging`.
- **Zero Stock:** Handled gracefully by the UI if no mapped stock data is present for a specific bank.
- **Directory Stats:** High level stats (total states, total banks) are aggregated locally on the homepage via a static `/data/blood_banks.json` file.

---

## SECTION 14 — PLEDGE / DONATION FLOW

Public users can take a blood donation pledge without registering for an account.
- Flow: `Pledge Form` -> `RPC function (Security Definer)` -> `Generates unique Certificate Number`.
- Access: Certificate can be publicly verified at `/pledge/certificate/:certificateNumber`.
- Security: Privacy fixes (`DRAFT_02_pledge_security_FINAL.sql`) ensure public users cannot query PII from the `pledges` table directly.

---

## SECTION 15 — BLOOD CAMPS

Organizers can manage the entire lifecycle of a blood donation camp:
- Organizers create a camp in `draft` state.
- Super Admins verify the camp (`verified`).
- Verified camps appear on the public `/blood-camps` page.

---

## SECTION 16 — DASHBOARDS

- **Donor Dashboard:** View matches and confirm donations.
- **Requester Dashboard:** Post blood requests, track fulfillment.
- **Organizer Dashboard:** Create and edit blood camps, view public camp registrations.
- **Super Admin Dashboard:** Oversee system health, verify organizer camps to prevent spam/fraud.

---

## SECTION 17 — FRONTEND DESIGN SYSTEM

- Uses **Tailwind CSS** for responsive styling.
- Design constraints emphasize high-end visual design ("anti-slop" agency tier) utilizing specific aesthetic guidelines (Double-Bezel, minimal gradients).
- **Accessibility:** Keyboard navigation implemented (e.g., `ServicesTabs.jsx` handles Arrow keys) and respects `usePrefersReducedMotion`.

---

## SECTION 18 — HOMEPAGE

The homepage is composed of:
- **Hero Section:** Core branding and call to action.
- **Services Section:** Managed by `ServicesTabs.jsx`, rendering five interactive tabs (Directory, Request, Donate, Camps, Register).
- **Routing:** Interactions dynamically route based on authentication status (handled by `useHomeNav.js`), gracefully directing unauthenticated users to `/login` or `/register`.

---

## SECTION 19 — SECURITY

**SECURITY CONTROLS IMPLEMENTED:**
- Strict Supabase RLS on all operational tables (`users`, `pledges`, `camps`, `donor_profiles`).
- Security Definer RPCs used to safely bypass RLS for specific public operations (like inserting pledges).
- Environment variables and secrets are handled via `.env` files (e.g., `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and GitHub Secrets (not exposed in repository code).
- Prevention of role self-escalation via database triggers (`fix_users_role_self_escalation.sql`).

---

## SECTION 20 — DATA FLOW DIAGRAMS

**A. User Authentication:**
`Signup -> Supabase Auth -> Trigger creates public.users profile -> RLS enabled`

**B. Blood Stock Mapping:**
`Scraper -> blood_stock_staging_buffer -> (atomic rename) -> blood_stock_import_staging <- (joined by stock_bank_mapping) -> blood_banks`

---

## SECTION 21 — AUTOMATION / CI/CD

- **GitHub Actions:** Configured to run Python ingestion scripts.
- **Workflows:** Include scheduled stock refreshing (cron jobs) to ensure real-time accuracy without overwhelming the frontend database connections.

---

## SECTION 22 — TESTING & QA

- **Mapping Verification (Programmatic):** 4,332 successful mappings tested in dry-run and applied to production. First 15 directory banks visually and programmatically validated for exact stock outputs.
- **Code-level & Interaction QA (Manual):** Read-only audits performed on `ServicesTabs.jsx` routing and reduced-motion edge cases.

---

## SECTION 23 — CURRENT PRODUCTION / PROJECT STATUS

| Area | Status | Evidence | Notes |
|------|--------|----------|-------|
| Frontend Routing | Implemented | `App.jsx` | Core auth/dashboards functional. |
| Stock Connector | Implemented | `20260930_atomic_staging_buffer.sql` | Atomic deployment works. |
| Stock Mapping | Implemented | `20261001_repair_stock_bank_mapping.sql` | Fully repaired. 4,332 mappings active. |
| Services UI | Audited | `ServicesTabs.jsx` | Ready for visual redesign. |

---

## SECTION 24 — KNOWN LIMITATIONS

- **Accessibility Bug:** In `ServicesTabs.jsx`, users with OS-level reduced motion turned on are currently blocked from using the tab interface.
- **External Dependencies:** Live stock accuracy strictly depends on the uptime and accuracy of the external source API.

---

## SECTION 25 — FUTURE IMPROVEMENTS

- **Documented/Planned:** Visual redesign of the Homepage Services section using high-end UI skills (Double-Bezel architecture).
- **Documented/Planned:** Auto-displaying available stock directly on the Blood Bank Directory cards without requiring a "View Stock" user interaction.

---

## SECTION 25A — FUTURE PRODUCT ROADMAP / PLANNED FEATURES

**IMPORTANT:**
This section is for FUTURE / PLANNED functionality.
None of these features are currently implemented unless explicitly stated.

### 1. LIFE-LINK RAG / AI ASSISTANT
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Users have complex questions about blood donation, eligibility, and workflows.
- **User:** All users.
- **How it works:** A Retrieval-Augmented Generation (RAG) assistant integrated into Life-Link. Users ask natural-language questions, and the AI retrieves trusted Life-Link knowledge (directory, live stock, FAQs) to generate grounded responses.
- **Example:** "Where can I find A+ blood near Pune?"
- **Complexity:** High
- **Dependencies:** Vector database, LLM integration, real-time data syncing.

### 2. AI-POWERED BLOOD MATCHING / SMART MATCHING
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Manual sorting of blood requests and potential matches is inefficient.
- **How it works:** Prioritize matches based on location, urgency, stock, and donor reliability, while strictly adhering to deterministic medical compatibility rules.
- **Complexity:** High

### 3. PREDICTIVE BLOOD DEMAND
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Unpredictable blood shortages and seasonal variations.
- **How it works:** Use historical data to identify demand patterns, predict high-demand groups, and forecast camp requirements.
- **Complexity:** High

### 4. SMART DONATION CAMP RECOMMENDATIONS
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Organizers don't know the optimal time and location for camps.
- **How it works:** Recommend where and when a camp should be organized based on historical data, local population, and current inventory.
- **Complexity:** Medium to High

### 5. REAL-TIME / INTELLIGENT SHORTAGE ALERTS
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Shortages are only noticed when explicitly checked.
- **How it works:** Automatically detect and alert on critical shortages (e.g., "AB- stock is critically low in Pune").
- **Complexity:** Medium

### 6. DONOR ENGAGEMENT / SMART NOTIFICATIONS
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Donors forget to donate or don't know when their blood type is needed.
- **How it works:** Personalized notifications based on eligibility, location, and demand.
- **Complexity:** Medium

### 7. DONOR RELIABILITY / TRUST SYSTEM
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Users confirming matches but failing to show up.
- **How it works:** Track attendance history, cancellation patterns, and build a trust indicator system with anti-abuse mechanisms.
- **Complexity:** Medium

### 8. SMART BLOOD-BANK DIRECTORY
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Directory filtering is manual.
- **How it works:** Natural-language search (e.g., "Find me nearby blood centres reporting O+").
- **Complexity:** Medium

### 9. MAP-BASED BLOOD AVAILABILITY
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Geographic proximity is hard to visualize.
- **How it works:** Interactive map showing banks, camps, and stock availability.
- **Complexity:** Medium

### 10. BLOOD REQUEST INTELLIGENCE
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Emergency requests are treated similarly to standard requests.
- **How it works:** Urgency classification, automatic matching, duplicate detection.
- **Complexity:** High

### 11. ADMIN ANALYTICS / NATIONAL BLOOD NETWORK DASHBOARD
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Lack of national oversight.
- **How it works:** State-level availability, trends, shortage areas, and camp performance analytics.
- **Complexity:** High

### 12. MULTILINGUAL AI ASSISTANT
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Language barriers for Indian users.
- **How it works:** RAG assistant supporting multiple Indian languages with strict medical translation accuracy.
- **Complexity:** High

### 13. VOICE ASSISTANT / ACCESSIBILITY
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Accessibility and ease of use.
- **How it works:** Voice interaction (e.g., "Find O negative blood near me").
- **Complexity:** High

### 14. EMERGENCY MODE
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Normal UI is too complex during emergencies.
- **How it works:** Simplified request flow with priority routing (does not replace medical triage).
- **Complexity:** Medium

### 15. VERIFIED DATA / TRUST LAYER
**Status: PLANNED / FUTURE SCOPE**
- **Problem:** Users need to trust the freshness of the data.
- **How it works:** Explicit indicators for last stock refresh, verified facility status, and data source.
- **Complexity:** Low

### 16. FUTURE ARCHITECTURE
**Status: PROPOSED FUTURE ARCHITECTURE**
```text
                    LIFE-LINK
                        |
        ┌───────────────┼────────────────┐
        |               |                |
   Current Core     Intelligence     Experience
        |               |                |
 Directory          RAG Assistant     Web App
 Auth               Smart Matching    Mobile
 Stock               Forecasting      Voice
 Camps               Alerts           Maps
 Requests            Analytics        Notifications
        |               |
        └─────── Data / AI Layer ──────┘
```

### 17. ROADMAP PRIORITIZATION
*Note: Proposed roadmap structure, not a fixed commitment.*
- **PHASE 1 (Near-term):** Improved directory intelligence, freshness indicators, smarter notifications, map integration.
- **PHASE 2 (Intelligence):** RAG assistant, smart matching, shortage alerts, analytics.
- **PHASE 3 (Advanced):** Predictive demand, intelligent camp recommendations, multilingual/voice assistant, national network intelligence.

### 18. PPT-READY FUTURE VISION
- **Today:** Life-Link connects donors, requesters, blood banks, and camps.
- **Next:** Life-Link becomes an intelligent coordination layer using trusted live data.
- **Future:** Life-Link evolves toward a national blood-network intelligence platform.
*Major Future Capabilities (PLANNED):* RAG AI assistant, intelligent blood matching, predictive demand, shortage alerts, smart camps, maps, donor intelligence, multilingual/voice access, national analytics.

---

## SECTION 26 — COMPLETE FILE / CODE MAP

```
src/
├── components/
│   ├── auth/         # ProtectedRoute, Auth forms
│   ├── homepage/     # ServicesTabs, Hero, useHomeNav
│   ├── common/       # ToastContainer, SkipToContent, etc.
│   └── pledge/       # CertificatePage
├── pages/            # Page-level components (Directory, Dashboards, Home)
├── context/          # AuthContext, ThemeContext, ToastContext
supabase/
├── migrations/       # RLS policies, table creations, atomic buffer logic
scripts/              # Python ingestion scripts
public/
│   └── data/         # blood_banks.json (Static directory stats)
```

---

## SECTION 27 — PRESENTATION-READY SUMMARY

### Project in 30 seconds
Life-Link is a national, real-time platform connecting blood donors, hospitals, and blood banks. It features a live directory with real-time stock levels, secure dashboards for donors and organizers, and public pledging mechanisms.

### Key Features
Live Blood Stock Directory, Role-based Dashboards, Blood Donation Pledging with Verifiable Certificates, Blood Camp Organization and Verification.

### Technology Stack
React (Vite), Tailwind CSS, Supabase (PostgreSQL, Auth, RLS), Python automation.

### Architecture
Single-page application directly querying a securely configured Supabase backend, decoupled from a robust, atomic background data-ingestion pipeline.

### Main User Roles
Donor, Requester, Organizer, Super Admin.

### Major Innovation / Technical Highlights
The atomic staging buffer and robust ID-mapping architecture. This allows the platform to seamlessly ingest and normalize external, highly-volatile hashed IDs without causing downtime or exposing malformed data to frontend users.

### Future Vision
**Status: FUTURE / PROPOSED**
- **CURRENT PLATFORM** → CONNECTED BLOOD NETWORK
- **NEXT** → INTELLIGENT BLOOD COORDINATION
- **FUTURE** → NATIONAL BLOOD-NETWORK INTELLIGENCE PLATFORM

*Highlight features (PLANNED):* RAG assistant, intelligent matching, predictive demand, shortage alerts, smart camps, maps, donor intelligence, multilingual/voice interaction, and analytics.

---

## APPENDIX A — GLOSSARY

- **Life-Link:** The primary application.
- **Atomic Promotion:** The database technique of renaming staging tables inside a single transaction to guarantee zero-downtime data refreshing.
- **source_bank_id:** The highly volatile hashed ID provided by the external data source.
- **blood_bank_id:** The internal, stable UUID for a blood bank inside Life-Link.
- **RLS:** Row Level Security (Supabase/Postgres).

---

## APPENDIX B — VERIFIED FACTS

- PROJECT_NAME: Life-Link
- FRONTEND: React + Vite + Tailwind CSS
- DATABASE: PostgreSQL via Supabase
- MAPPING_COUNT: 4332
- DUPLICATE_SOURCE_IDS: 0
- DUPLICATE_BLOOD_BANK_IDS: 0
- LIVE_STOCK_VERIFIED: Safdarjung yields 1152 units

---

## APPENDIX C — SOURCE TRACEABILITY

- **Claim:** stock_bank_mapping contains 4,332 mappings.
  - **Source:** Repository QA audits & `20261001_repair_stock_bank_mapping.sql` execution results.
- **Claim:** Atomic Promotion is used for data ingestion.
  - **Source:** `supabase/migrations/20260930_atomic_staging_buffer.sql`.
- **Claim:** Users with reduced motion are blocked on Services.
  - **Source:** Code analysis of `src/components/homepage/ServicesTabs.jsx`.
