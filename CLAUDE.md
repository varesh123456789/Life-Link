# LifeLink — Claude Code Project Context

## About This Project
LifeLink is a blood donation platform built with **React + Vite + Tailwind CSS**, backed by **Supabase** (PostgreSQL + Auth + Edge Functions). It connects blood donors, requesters, blood camp organizers, and a super-admin.

## Architecture Overview
See **BLOODBANK_ARCHITECTURE.md** (project root) for the full system design.

Stack:
- **Frontend**: React 18, Vite, Tailwind CSS
- **Backend**: Supabase (hosted PostgreSQL, Auth, Realtime, Storage)
- **Edge Functions**: Deno/TypeScript (in supabase/functions/)
- **Data**: Blood bank directory dataset (data/)

## Key Directories
| Path | Purpose |
|------|---------|
| src/pages/ | Route-level page components |
| src/components/ | Reusable UI components |
| src/context/ | React Context providers (Auth, Theme, Toast) |
| src/lib/ | Supabase client initialization |
| src/utils/ | Pure utility functions |
| supabase/migrations/ | SQL migrations (RLS policies, tables, RPCs) |
| supabase/functions/ | Edge Functions (Deno) |
| data/ | Blood bank directory dataset |
| scripts/ | Seed scripts |
| public/ | Static assets |

## User Roles
- **donor** — registers/logs in, views dashboard, makes pledges
- **requester** — registers/logs in, views dashboard, requests blood
- **organizer** — manages blood camps
- **super_admin** — full platform oversight

## Frontend Routes (src/App.jsx)
- / → HomePage
- /login → LoginPage
- /register → RegisterPage (donor or requester)
- /pledge → PledgePage (multi-step pledge form)
- /pledge/certificate → CertificatePage (PDF/share)
- /camps → BloodCampsPage
- /dashboard/donor → DonorDashboardPage
- /dashboard/requester → RequesterDashboardPage
- /dashboard/organizer → OrganizerDashboardPage
- /dashboard/admin → SuperAdminDashboardPage

## Blood Camps
- Page: src/pages/BloodCampsPage.jsx
- Lists upcoming and past blood donation camps
- Organizer role creates and manages camps via OrganizerDashboardPage
- Data stored in Supabase (camps table with RLS)

## Pledge / Certificate Flow
- Multi-step form: src/components/pledge/PledgeFormMultiStep.jsx
- Stored via RPC: supabase/migrations/create_pledge_rpc.sql
- Schema: supabase/migrations/create_pledges_table.sql + extend_pledges_table.sql
- Certificate delivery: supabase/functions/send-pledge-certificate/index.ts (Deno Edge Function)
- Certificate UI: src/components/pledge/CertificatePage.jsx

## Supabase Migrations
| File | Purpose |
|------|---------|
| supabase/migrations/create_pledges_table.sql | Pledges table schema + RLS |
| supabase/migrations/create_pledge_rpc.sql | RPC for atomic pledge insert |
| supabase/migrations/extend_pledges_table.sql | Schema extensions |

## Auth
- Provider: Supabase Auth (email/password)
- Context: src/context/AuthContext.jsx
- Route guard: src/components/auth/ProtectedRoute.jsx
- Registration forms split by role: DonorRegistrationForm.jsx / RequesterRegistrationForm.jsx

## Supabase Client
- src/lib/supabaseClient.js — initialized from env vars (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)

## Blood-Bank Dataset
- Directory: data/
- Raw CSVs: data/raw/ (blood center directory)
- Seeded into Supabase via scripts/seed/

## Graphify Knowledge Graph
- Run /graphify . inside Claude Code to regenerate
- Output: graphify-out/ (graph.json, graph.html, GRAPH_REPORT.md)
- graphify-out/ is gitignored — local only
- Re-run after significant structural changes

## Important: Separate Files
- BLOODBANK_ARCHITECTURE.md — kept separate intentionally, do NOT merge into README

## .env Variables (do NOT print values)
- VITE_SUPABASE_URL
- VITE_SUPABASE_ANON_KEY
