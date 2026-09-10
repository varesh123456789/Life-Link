# 🩸 LifeLink

> **Emergency Blood Network & Healthcare Coordination Platform**  
> *Connecting Requesters, Voluntary Donors, Verified Clinical Facilities, and National Blood Bank Directories.*

---

## 📖 Project Overview

**LifeLink** is a specialized emergency healthcare platform designed to streamline blood procurement during critical medical situations. It bridges the gap between individuals facing urgent transfusion needs, local voluntary blood donors, authorized hospital facilities, and a comprehensive national blood bank directory of 4,615+ facilities across India.

### Core Operating Principle
> ⚠️ **Directory Information Disclosure**:  
> LifeLink provides direct directory data for verified national blood banks to help patients locate nearby facilities rapidly. **Directory listings do not represent live or guaranteed blood stock levels.** Contacting the facility directly to confirm availability before relying on it is required. If blood cannot be secured via blood banks, LifeLink provides a structured escalation mechanism to request urgent voluntary donor assistance.

---

## 🎯 Problem Statement

During emergency medical procedures, surgeries, or trauma care, securing compatible blood is often fraught with critical delays:
1. **Scattered Information**: Patients and caregivers struggle to locate nearby blood banks with component separation capabilities.
2. **Unstructured Outreach**: Emergency blood calls are frequently broadcast onto unverified social media channels, causing chaotic communication and delays.
3. **Lack of Facility Verification**: Transfusions require authorized medical facilities to ensure safety, cross-matching, and legitimate clinical oversight.
4. **Donor Fatigue & Tracking**: Without automated reliability scoring and cooldown intervals, voluntary donors are either overwhelmed or unnotified when their specific blood type is required nearby.

---

## 💡 Solution Overview

LifeLink implements a **Directory-First Request Flow (Phase 2.5B)** that balances institutional facility lookup with voluntary donor dispatch:

```
Requester Needs Blood
        │
        ▼
[Step 1] Check Nearby Blood Banks (Directory)
        │
        ├── View Facilities in City / District / State
        ├── Filter by Component Capability (PRBC, Platelets, FFP)
        └── Direct Telephone Call to Facility
        │
        ▼
   Blood Found?
    ├── YES ──► Use Facility Directly
    └── NO  ──► [Step 2] Escalate to LifeLink Voluntary Donor Request
                     │
                     ▼
             Automated Matching Engine (Blood Compatibility + Location)
                     │
                     ▼
             Matched Donors Receive Instant Alerts (Accept / Decline)
                     │
                     ▼
             Accepted Donor Contact Shared Securely with Requester
                     │
                     ▼
             Bedside Donation & Cross-Matching at Verified Hospital
                     │
                     ▼
             Donation Outcome Recorded (Fulfilled / No-Show)
                     │
                     ▼
             Donor Reliability Score Updated & 90-Day Cooldown Starts
```

---

## 🏗 System Architecture

LifeLink is architected as a secure Single Page Application (SPA) backed by Supabase for relational data storage, row-level security, and atomic database functions.

```
┌─────────────────────────────────────────────────────────────┐
│                 React 18 Single Page App                    │
│      (Vite • Tailwind CSS • Dual Theme Design System)       │
└──────────────────────────────┬──────────────────────────────┘
                               │ HTTPS / RPC Calls
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                      Supabase Backend                       │
│  ├── Authentication (JWT & Role-Based Session Claims)       │
│  ├── PostgreSQL Database (7 Core Relational Tables)         │
│  ├── Row-Level Security (RLS Policies per Role)             │
│  └── Stored Procedures / RPCs (Atomic Request & Matches)    │
└─────────────────────────────────────────────────────────────┘
```

### Technology Stack
- **Frontend Core**: React 18.3, React Router DOM 6.26, Vite 5.3
- **Styling & Design System**: Tailwind CSS 3.4 + Custom CSS Token System (Light & Dark Modes)
- **Forms & Validation**: React Hook Form 7.52, Zod 3.23, `@hookform/resolvers`
- **Data Visualization**: D3-Geo 3.1 (Interactive India State Map)
- **Backend & Database**: Supabase JS SDK 2.45, PostgreSQL, Supabase Auth

---

## 👥 User Roles & Permissions

LifeLink implements strict role-based access control (RBAC) partitioned across four distinct roles:

### 1. 🩸 Blood Donor (`donor`)
- **Profile & Medical Data**: Blood group, date of birth, designated city, last donation date.
- **Availability Control**: One-click live availability toggle (Active vs. Paused).
- **Match Alerts**: Receive real-time compatible emergency match alerts with hospital name, units, and urgency level.
- **Actions**: Accept or decline incoming match requests.
- **Reliability & Cooldown**: Automated 90-day cooldown calculation and reliability rating (0–100 scale).

### 2. 🧑‍🦽 Blood Requester (`requester`)
- **Phase 2.5B Directory Search**: Search 4,615+ national blood banks by city with automatic district/state fallbacks and component badging.
- **Donor Assistance Escalation**: Create emergency blood requests linked to verified partner hospitals.
- **Real-Time Match Tracking**: View accepted voluntary donors with verified contact details.
- **Outcome Management**: Confirm bedside donation outcomes (`Fulfilled` vs. `No-Show`) to keep platform records accurate.

### 3. 🏥 Hospital Administrator (`hospital_admin`)
- **Institutional Registration**: Submits official medical license number, hospital phone, address, and facility credentials.
- **Verification Gate**: Account initially created as `verified = false` with features locked until authorized by a Super Admin.
- **Clinical Request Queue**: Once verified, monitors and coordinates incoming clinical transfusion requirements designated for their facility.

### 4. 👑 Super Admin (`super_admin`)
- **Restricted Access**: Administrative platform role (not available for public self-registration).
- **Hospital Authorization Workflow**: Reviews license numbers and approves or rejects pending hospital applications.
- **Platform Analytics**: Monitors real-time user accounts, active requests, matches, and fulfilled transfusions.
- **National Directory Management**: Full searchable directory of 4,615 blood banks with capability filters and pagination.

---

## 🔄 Blood Request Lifecycle

```
[Requester] Creates Request (RPC: create_blood_request)
  │
  ├── Status: 'open'
  └── Urgency: 'normal' | 'high' | 'critical'
        │
        ▼
[Matching System]
  │ Matches compatible donors in the designated city
  └── Status transitions to 'matched' when candidate donors are notified
        │
        ▼
[Donor] Responds to Match Alert (RPC: respond_to_match)
  │
  ├── 'declined' ──► Match closed; alternative donors notified
  └── 'accepted' ──► Donor contact revealed to Requester
        │
        ▼
[Bedside Transfusion & Outcome] (RPC: mark_donation_outcome)
  │
  ├── 'fulfilled' ──► Request status: 'fulfilled'; Donor donation count +1; cooldown starts
  └── 'no_show'   ──► Donor reliability score adjusted; request re-opened for matching
```

---

## 🏥 Hospital Verification Lifecycle

```
[Hospital Admin Registration]
  │ Admin registers with Hospital Name, City, Phone, Address & Medical License
  └── Row created in public.hospitals (verified = false)
        │
        ▼
[Verification Gate]
  │ Hospital Admin Dashboard displays "Account Pending Verification" banner
  └── Clinical blood request access remains locked
        │
        ▼
[Super Admin Review]
  │ Super Admin inspects license number in "LifeLink Hospitals" workspace
  │
  ├── [APPROVE] ──► UPDATE public.hospitals SET verified = true
  │                 └── Dashboard unlocked; Hospital enabled in Requester dropdown
  │
  └── [REJECT]  ──► DELETE FROM public.hospitals & public.users
                    └── Application purged from unverified queue
```

---

## 🩸 National Blood Bank Directory

LifeLink includes a verified national directory of **4,615 blood banks** across all 35 Indian States and Union Territories.

- **Data Source**: Official dataset stored at [`public/data/blood_banks.json`](file:///d:/CEP/CEP/lifelink-app/public/data/blood_banks.json) with fallback support for `public.blood_banks` database table.
- **Search Capabilities**: Instant search by Facility Name, City, District, State, and Pincode.
- **Filters**: State dropdown and Component Separation capability toggle (Whole Blood vs. Component Capable).
- **Location Matching Fallback**:
  1. *Exact City Matches*: Labeled `Blood Banks in [City]`.
  2. *District Fallback*: Labeled `Other Facilities in [District] District`.
  3. *State Fallback*: Labeled `Other Facilities in [State]`.
- **Direct Actions**: Instant `tel:` clickable call links for facility contact numbers.

---

## 📊 Super Admin Workspaces

The Super Admin Dashboard (`/dashboard/super-admin`) is organized into three operational workspaces:

```
Super Admin Dashboard
│
├── 1. 📊 Platform Overview
│      ├── Platform Accounts (Total Users, Donors, Requesters, Hospital Admins)
│      ├── Healthcare Network Overview (Hospitals vs. Blood Banks)
│      └── Operational Summary (Open, Matched, Fulfilled Requests & Completed Units)
│
├── 2. 🏥 LifeLink Hospitals
│      ├── Pending Verification Queue (Review license, Approve, Reject)
│      ├── Verified Partner Registry (Authorized facilities)
│      └── Real-time Hospital Search
│
└── 3. 🩸 National Blood Bank Network
       ├── 4,615 Total Facilities Explorer
       ├── Search by Name / City / Pincode
       ├── State & Component Separation Filters
       └── Server-Style Paginated Table (25 items/page)
```

---

## 🗄 Database Architecture

The application relies on PostgreSQL tables configured in Supabase:

| Table Name | Purpose | Key Relationships | Primary Fields |
| :--- | :--- | :--- | :--- |
| `public.users` | Central user account records | Extends `auth.users` | `id`, `name`, `email`, `phone`, `city`, `role` (`donor`, `requester`, `hospital_admin`, `super_admin`) |
| `public.donor_profiles` | Voluntary donor details & status | 1-to-1 with `public.users` | `user_id`, `blood_group`, `date_of_birth`, `last_donation_date`, `availability`, `reliability_score` |
| `public.hospitals` | Institutional hospital facilities | Many-to-1 with `public.users` (`admin_user_id`) | `id`, `name`, `address`, `city`, `phone`, `license_number`, `verified`, `admin_user_id` |
| `public.requests` | Emergency patient blood requests | Links `requester_id` (`users`) & `hospital_id` (`hospitals`) | `id`, `requester_id`, `hospital_id`, `blood_group`, `units_required`, `urgency_level`, `status`, `note` |
| `public.matches` | Automated matches between requests & donors | Links `request_id` (`requests`) & `donor_id` (`users`) | `id`, `request_id`, `donor_id`, `match_score`, `response_status` (`pending`, `accepted`, `declined`) |
| `public.donations` | Verified historical donation outcomes | Links `request_id` & `donor_id` | `id`, `request_id`, `donor_id`, `completion_status` (`completed`, `no_show`), `verified_at` |
| `public.blood_banks` | National blood bank registry (DB mirror) | Standalone directory | `id`, `name`, `state`, `district`, `city`, `address`, `pincode`, `phone`, `category`, `component_enabled`, `serviceTime` |

---

## ⚡ Supabase RPC Functions

The application delegates critical transactional operations to atomic stored procedures:

### 1. `create_blood_request`
- **Purpose**: Creates an emergency blood request and automatically initiates compatible donor matching.
- **Parameters**: `p_blood_group` (TEXT), `p_units` (INT), `p_urgency` (TEXT), `p_hospital_id` (UUID), `p_note` (TEXT).
- **Used In**: [`RequesterDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/RequesterDashboardPage.jsx) (Stage 2 Submit).

### 2. `respond_to_match`
- **Purpose**: Records a voluntary donor's response to an emergency match alert.
- **Parameters**: `p_match_id` (UUID), `p_response` (TEXT: `'accepted'` | `'declined'`).
- **Used In**: [`DonorDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/DonorDashboardPage.jsx).

### 3. `mark_donation_outcome`
- **Purpose**: Records bedside donation outcome, marks request status, and updates donor history.
- **Parameters**: `p_request_id` (UUID), `p_donor_id` (UUID), `p_outcome` (TEXT: `'fulfilled'` | `'no_show'`).
- **Used In**: [`RequesterDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/RequesterDashboardPage.jsx).

### 4. `get_public_stats`
- **Purpose**: Fetches platform-wide aggregate numbers for public display without violating RLS.
- **Parameters**: None.
- **Used In**: [`HomePage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/HomePage.jsx).

---

## 🧩 Frontend Architecture

```
lifelink-app/
├── public/
│   ├── data/
│   │   ├── blood_banks.json        # 4,615 National Blood Bank Dataset (with verified legacy enrichment)
│   │   └── india_states.geojson    # Geographic State Boundaries
├── src/
│   ├── components/
│   │   ├── auth/                   # Registration forms & ProtectedRoute
│   │   ├── common/                 # Reusable UI (Navbar, Card, Button, Badge, Inputs, ThemeToggle)
│   │   └── homepage/               # Public landing page sections
│   ├── context/
│   │   ├── AuthContext.jsx         # User session & profile management
│   │   └── ThemeContext.jsx        # Dual-theme persistence ([data-theme="light"|"dark"])
│   ├── lib/
│   │   └── supabaseClient.js       # Supabase client instance
│   ├── pages/
│   │   ├── dashboard/              # Role-specific dashboard views
│   │   │   ├── DonorDashboardPage.jsx
│   │   │   ├── HospitalAdminDashboardPage.jsx
│   │   │   ├── RequesterDashboardPage.jsx
│   │   │   └── SuperAdminDashboardPage.jsx
│   │   ├── HomePage.jsx            # Public landing page
│   │   ├── LoginPage.jsx           # User authentication
│   │   └── RegisterPage.jsx        # Role selection & registration onboarding
│   ├── utils/
│   │   ├── ageCalculator.js        # 18+ Donor age verification
│   │   ├── bloodGroups.js          # Blood group compatibility matrix & colors
│   │   ├── cities.js               # Major Indian city list
│   │   └── reliability.js          # Donor reliability scoring & badges
│   ├── App.jsx                     # Application router & provider root
│   ├── index.css                   # Global design tokens & Tailwind directives
│   └── main.jsx                    # React entrypoint
├── package.json
└── vite.config.js
```

---

## 🗺 Application Routes

| Route | Allowed Roles | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Homepage, network map, educational content, public stats, two-slide metrics/pledge carousel |
| `/login` | Public | User login with role-based redirection |
| `/register` | Public | Role selection and registration onboarding |
| `/pledge` | Public | Blood Donation Pledge placeholder (future feature entry point) |
| `/dashboard/donor` | `donor` | Donor availability, pending match requests, donation stats |
| `/dashboard/requester` | `requester` | Directory-first blood bank search, donor request creation, outcome tracking |
| `/dashboard/hospital-admin` | `hospital_admin` | Hospital credentials verification view, clinical request queue |
| `/dashboard/super-admin` | `super_admin` | Platform overview, hospital approvals, national directory management |

---

## 🎨 UI / UX Design System

LifeLink features a dual-theme design system engineered for clinical clarity and high readability:

- **Light Mode (Healthcare SaaS)**: Built with soft slate canvas (`#F8FAFC`), pure white surfaces (`#FFFFFF`), neutral secondary panels (`#F1F5F9`), crisp deep slate typography (`#0F172A`), and medical red action accents (`#C8102E`).
- **Dark Mode (Clinical Night)**: Built with deep obsidian canvas (`#070708`), surface cards (`#14171A`), secondary panels (`#191D21`), high-contrast text (`#FFFFFF` / `#C8CDD2`), and glowing crimson accents (`#E21A3A`).
- **Interactive Theme Toggle**: Integrated into the global navigation bar and login/register headers with automatic `localStorage` persistence and system-preference detection.

---

## 🔐 Security & Access Control

- **Row Level Security (RLS)**: PostgreSQL tables are protected by policies ensuring users can only read/mutate records permissible for their role.
- **Client Route Guards**: [`ProtectedRoute.jsx`](file:///d:/CEP/CEP/lifelink-app/src/components/auth/ProtectedRoute.jsx) intercepts unauthorized attempts and redirects users to their appropriate dashboard.
- **Data Privacy**: Donor personal contact details are never exposed publicly; they are only shared with a requester once the donor explicitly accepts a match.
- **Zero Secrets in Code**: All sensitive credentials are provided strictly via environment variables.

---

## 📦 Installation & Setup

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn

### 1. Clone & Install Dependencies
```bash
git clone <repository-url>
cd lifelink-app
npm install
```

### 2. Environment Configuration
Create a `.env` file in the root directory:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

### 3. Start Local Development Server
```bash
npm run dev
```

---

## 🚀 Build & Deployment

To compile the production-ready bundle:
```bash
npm run build
```
The output will be built into the `dist/` directory and can be deployed to any modern static hosting service (Vercel, Netlify, Cloudflare Pages, Firebase Hosting).

---

## 📁 Key Project Files

| File | Primary Responsibility |
| :--- | :--- |
| [`src/pages/dashboard/RequesterDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/RequesterDashboardPage.jsx) | Phase 2.5B Directory-First blood bank lookup, donor request creator, outcome tracking |
| [`src/pages/dashboard/DonorDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/DonorDashboardPage.jsx) | Donor availability toggle, emergency match alerts response (`respond_to_match`) |
| [`src/pages/dashboard/HospitalAdminDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/HospitalAdminDashboardPage.jsx) | Hospital facility registration details, verification state, clinical request queue |
| [`src/pages/dashboard/SuperAdminDashboardPage.jsx`](file:///d:/CEP/CEP/lifelink-app/src/pages/dashboard/SuperAdminDashboardPage.jsx) | 3-workspace hub for platform metrics, hospital approvals, national directory |
| [`src/context/ThemeContext.jsx`](file:///d:/CEP/CEP/lifelink-app/src/context/ThemeContext.jsx) | Dual-theme state provider (`light` / `dark`) and persistent root attribute management |
| [`src/index.css`](file:///d:/CEP/CEP/lifelink-app/src/index.css) | Central CSS variables design system for Light and Dark modes |
| [`public/data/blood_banks.json`](file:///d:/CEP/CEP/lifelink-app/public/data/blood_banks.json) | 4,615 verified Indian national blood bank facility dataset (current e-Raktosh scrape + enriched with legacy geo/operational data) |

---

## 🛣 Development Phases & Roadmap

### ✅ Implemented (Current State)
- **Phase 1**: Initial project setup, Supabase client integration, authentication, and core registration.
- **Phase 2**: Full blood request lifecycle, automated donor compatibility matching, match accept/decline workflow, bedside donation outcome confirmation (`fulfilled`/`no_show`), and donor reliability scoring.
- **Phase 2.5A**: Super Admin Dashboard with 3 workspaces (Platform Overview, Hospital Approvals Queue with license review, National Blood Bank directory with filters and pagination).
- **Phase 2.5B**: Requester Blood Bank Directory-First flow (nearby blood bank lookup before donor escalation, honest non-inventory disclaimer, smooth blood group carryover, and skip-to-donor emergency action).
- **Complete UI/UX Redesign**: Global design tokens system in `src/index.css`, dedicated clinical SaaS Light Mode alongside sleek Dark Mode across all pages, forms, and dashboards.

### ⏳ In Progress / Next Up
- Integration testing for high-concurrency match acceptance.
- Real-time WebSockets / Supabase Realtime channel subscription for instant match notifications.

### 📋 Planned (Future Roadmap)
- Direct hospital inventory API integrations (where live FHIR/eRaktKosh APIs are available).
- Automated SMS/WhatsApp emergency alerts via Twilio/Gupshup integration.
- Geolocation GPS-radius calculation for real-time donor distance sorting.

---

## 📝 Changelog

### 2026-09-09 — Blood Donation Pledge + Certificate Feature
#### Added
- **New Pledge Feature**: Complete Blood Donation Pledge system allowing public users to pledge to donate blood.
  - No authentication required
  - Beautiful pledge form with validation (Zod + React Hook Form)
  - Server-side certificate number generation (LL-PLEDGE-000001, etc.)
  - Public certificate pages with print/save functionality
  - Transactional email delivery via Resend
  - Supabase Edge Function for email handling
  - Professional certificate design matching LifeLink aesthetic

- **New Database Schema**:
  - `pledges` table with proper constraints and RLS
  - Sequence for unique certificate number generation
  - `create_pledge()` RPC function for secure pledge creation
  - Email status tracking (pending, sent, failed)

- **New Routes**:
  - `/pledge` — Pledge form landing page
  - `/pledge/certificate/:certificateNumber` — Public certificate display

- **New Components**:
  - `PledgeForm.jsx` — Form with validation
  - `CertificatePage.jsx` — Public certificate display
  - Updated `PledgePage.jsx` — Landing page with form and success state

- **New Edge Function**:
  - `send-pledge-certificate` — Sends pledge certificate emails via Resend

#### Security
- Server-side validation (no client-side certificate number generation)
- RLS policies prevent unauthorized access/modification
- Email never exposed on public certificate page
- API keys stored in Supabase secrets
- Graceful handling of email failures (don't block pledge)

#### User Experience
- Pledge form collects: full name, email, city, age confirmation, pledge confirmation
- Success screen shows certificate number and email confirmation
- Email contains link to public certificate page
- Beautiful, professional certificate design
- Print-friendly certificate styling
- Mobile-responsive layouts
- Full accessibility support

#### Database & Supabase
- New migrations in `supabase/migrations/`
- RPC function for secure pledge creation
- Edge Function for email delivery
- Sequence for unique certificate generation
- RLS policies for public access (insert/read) but prevent tampering

#### Files Created
- `supabase/migrations/create_pledges_table.sql`
- `supabase/migrations/create_pledge_rpc.sql`
- `src/components/pledge/PledgeForm.jsx`
- `src/components/pledge/CertificatePage.jsx`
- `supabase/functions/send-pledge-certificate/index.ts`
- `supabase/functions/send-pledge-certificate/deno.json`
- `PLEDGE_FEATURE_IMPLEMENTATION.md`

#### Files Modified
- `src/pages/PledgePage.jsx` — Replaced placeholder with full implementation
- `src/App.jsx` — Added certificate route

#### Known Limitations
- Rate limiting not implemented (can be added via middleware if needed)
- CAPTCHA not implemented (can be added if abuse occurs)
- No email verification double opt-in (acceptable for volunteer pledge)

#### Environment Variables Required
```env
# Frontend (already set)
VITE_SUPABASE_URL=https://[project-id].supabase.co
VITE_SUPABASE_ANON_KEY=[anon-public-key]

# Backend - Supabase Project Secrets (must configure)
RESEND_API_KEY=re_[your-api-key]
EMAIL_FROM=noreply@lifelink.app
PUBLIC_APP_URL=https://your-lifelink-domain.com
```

#### Setup Required
1. Apply database migrations: `supabase db push`
2. Configure Resend account and API key
3. Deploy Edge Function: `supabase functions deploy send-pledge-certificate`
4. Set Supabase project secrets
5. Test pledge form at `/pledge`

#### Integration
- Homepage "Take the Pledge" CTA now connects to full feature (not placeholder)
- Pledge form uses existing LifeLink design system
- Existing authentication/dashboards/blood requests unaffected
- No breaking changes to existing features

---

### 2026-09-09 — Homepage Hero Redesign & Two-Slide Metrics/Pledge Carousel
#### Added
- New `HeroMetricsCarousel.jsx` component: Two-slide carousel card in hero section.
  - **Slide 1**: Live Platform Metrics (preserved existing statistics: blood bank records, registered donors, blood requests, requests fulfilled).
  - **Slide 2**: Blood Donation Pledge introduction with "Take the Pledge" CTA (placeholder for future pledge/certificate feature).
- Auto-rotating carousel (5.5-second interval) with manual controls.
- Pagination indicators (● ○) with keyboard and mouse support.
- Full accessibility: `prefers-reduced-motion` respect, keyboard navigation (ArrowLeft/ArrowRight), aria-live regions, focus states.
- Stable carousel height (320px min-height) prevents layout shift during slide transitions.
- Navigation arrows (left/right) for manual slide control.
- New `/pledge` route (minimal placeholder page) for future Blood Donation Pledge feature implementation.
- Updated `Hero.jsx` to use new carousel component and improved headline typography.

#### Changed
- **Hero Headline**: Updated from "Every drop has a destination." to "Every **blood** has a **destination.**" with improved line break and red accent positioning for stronger visual hierarchy.
- **Hero Layout**: Improved spacing and visual hierarchy between left copy section and right carousel card.
- **Right Column Card**: Replaced static 2x2 metrics grid with two-slide carousel system while preserving all existing statistics and data sources.

#### Not Implemented (Out of Scope)
- Full pledge form and submission system.
- Pledge database schema or Supabase tables.
- Certificate generation or numbering.
- Certificate page or public verification.
- PDF export or certificate downloads.
- Email sending or Resend integration.
- Supabase Edge Functions for pledge emails.
- Pledge RLS policies or CAPTCHA/rate limiting.

#### Responsive & Accessibility
- Carousel tested and verified at desktop, laptop, tablet, and mobile breakpoints.
- No horizontal overflow; proper text wrapping at all viewport sizes.
- Stable carousel height prevents visual jumping.
- All carousel controls keyboard-accessible.
- `prefers-reduced-motion` respected: slides fade without translate animation.
- Screen reader support with proper `aria-live` and `aria-hidden` attributes.

#### Database & Supabase
- Zero database changes; all existing RPC calls preserved.
- Existing statistics queries (`get_public_stats`) continue to power Slide 1 metrics.
- No new tables or migrations required.

#### Files Modified
- `src/components/homepage/Hero.jsx` — Updated to use new carousel component; headline redesigned.
- `src/components/homepage/useHomeNav.js` — Added `handleTakePledge` handler.
- `src/App.jsx` — Added `/pledge` route.

#### Files Created
- `src/components/homepage/HeroMetricsCarousel.jsx` — New carousel component.
- `src/pages/PledgePage.jsx` — Minimal placeholder page for future pledge feature.

---

### 2026-08-27 — Full Application UI/UX Redesign & Design System
#### Added
- Central CSS variable token system in `src/index.css` supporting light and dark themes.
- Global navigation theme toggle on authenticated `Navbar.jsx` with active role badges.
- Standardized `Card.jsx`, `Button.jsx`, `Badge.jsx`, `Input.jsx`, `Select.jsx`, and `ProfileEditModal.jsx`.

#### Changed
- Redesigned `LoginPage.jsx` and `RegisterPage.jsx` with onboarding role selection cards.
- Redesigned `DonorDashboardPage.jsx`, `RequesterDashboardPage.jsx`, `HospitalAdminDashboardPage.jsx`, and `SuperAdminDashboardPage.jsx` to support Light Mode and Dark Mode.
- Refined Phase 2.5B directory-first flow with honest disclaimers and explicit city/district/state fallbacks.

#### Database
- Zero database changes; all RPC calls (`create_blood_request`, `respond_to_match`, `mark_donation_outcome`) preserved.

#### Files
- `src/index.css`
- `src/components/common/Navbar.jsx`
- `src/components/common/Card.jsx`
- `src/components/common/Button.jsx`
- `src/components/common/Badge.jsx`
- `src/components/common/Input.jsx`
- `src/components/common/Select.jsx`
- `src/components/common/ProfileEditModal.jsx`
- `src/pages/LoginPage.jsx`
- `src/pages/RegisterPage.jsx`
- `src/pages/HomePage.jsx`
- `src/pages/dashboard/DonorDashboardPage.jsx`
- `src/pages/dashboard/RequesterDashboardPage.jsx`
- `src/pages/dashboard/HospitalAdminDashboardPage.jsx`
- `src/pages/dashboard/SuperAdminDashboardPage.jsx`
- `README.md`
