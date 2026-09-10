# LifeLink — System Architecture

The actual architecture of the LifeLink project: a focused, 3-role platform that connects voluntary blood donors with patients in need, anchored on a static national blood-bank directory. This document describes the system **as built** in the codebase, not an aspirational design.

---

## 1. What LifeLink Is

A public health coordination platform with two complementary surfaces:

1. **Public surface** — anonymous visitors see a national blood-bank directory (4,600+ records), a compatibility selector, and a registration entry point.
2. **Authenticated surface** — registered donors and requesters run the actual coordination in role-specific dashboards.

The data flow is intentionally simple: requesters create blood requests, the platform auto-matches compatible donors near them, donors accept or decline, requesters record outcomes.

---

## 2. User Roles (3, not 5)

| Role | Who | What they do |
|---|---|---|
| **Donor** | Voluntary donor | Set blood group, city, last-donation date, availability; receive match alerts; accept/decline; build reliability score |
| **Requester** | Patient / family member | Search the blood-bank directory; create a blood request; track matches; record fulfillment |
| **Super Admin** | Internal platform owner | View platform metrics; browse the national blood-bank directory; manage users |

**Removed roles (intentionally):** Hospital Admin, Blood Center Admin. Hospitals are not first-class accounts — they are read-only entries in a static dataset. The platform does not manage hospital inventory, schedules, or staff. It is a coordination layer between patients and voluntary donors.

---

## 3. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite |
| Styling | Tailwind CSS + CSS custom-property design tokens |
| Routing | React Router v6 |
| State | React Context (auth, theme, toasts) + local component state |
| Backend | Supabase (Postgres + Auth + RLS) |
| Maps / data | Leaflet (India map) + static JSON dataset (`/public/data/blood_banks.json`) |
| Auth | Supabase Auth (email + password, email verification required) |
| Build | Vite → static SPA |

No Node server, no Redis, no background-job runner. All business logic lives in three Postgres RPCs: `create_blood_request`, `respond_to_match`, `mark_donation_outcome`.

---

## 4. System Diagram

```
┌───────────────────────────────────────────────────────────────────┐
│                          FRONTEND (SPA)                            │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────┐        │
│  │ Public  │  │  Donor   │  │Requester │  │ Super Admin  │        │
│  │  Home   │  │Dashboard │  │Dashboard │  │  Dashboard   │        │
│  └────┬────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘        │
│       │            │             │               │                │
│       └────────────┴─────────────┴───────────────┘                │
│                              │  (HTTPS + Supabase JWT)            │
└──────────────────────────────┼────────────────────────────────────┘
                               │
┌──────────────────────────────┼────────────────────────────────────┐
│                              ▼            SUPABASE                 │
│  ┌──────────────────┐  ┌─────────────────┐  ┌──────────────────┐  │
│  │   Auth (GoTrue)  │  │  Postgres + RLS │  │  3 RPC functions │  │
│  └──────────────────┘  └─────────────────┘  └──────────────────┘  │
│       │              ┌─────────┴─────────┐          │              │
│       │              │ 5 public tables:  │          │              │
│       │              │ users             │          │              │
│       │              │ donor_profiles    │          │              │
│       │              │ requests          │          │              │
│       │              │ matches           │          │              │
│       │              │ donations         │          │              │
│       │              └───────────────────┘          │              │
└───────┼──────────────────────────────────────────────┼──────────────┘
        │                                              │
        ▼                                              ▼
   Email verification                            Static JSON dataset
   (Supabase SMTP)                              /data/blood_banks.json
                                                (4,617 records, baked
                                                 at build time)
```

---

## 5. Database Schema (Actual)

All `id` columns are UUIDs. `created_at` and `updated_at` timestamps on every table. RLS is **enabled on every table** — the database is the security boundary, not the SPA.

### 5.1 `users` (the identity table)

```sql
users
  id          UUID PK (matches auth.users.id)
  email       TEXT UNIQUE NOT NULL
  name        TEXT NOT NULL
  phone       TEXT
  city        TEXT
  role        TEXT NOT NULL          -- 'donor' | 'requester' | 'super_admin'
  created_at  TIMESTAMPTZ
```

One user, one role. A donor cannot be a requester on the same account (this is enforced at the application layer during registration).

### 5.2 `donor_profiles`

```sql
donor_profiles
  user_id              UUID PK FK → users.id
  blood_group         TEXT NOT NULL
  date_of_birth       DATE
  last_donation_date  DATE
  city                TEXT
  availability        BOOLEAN DEFAULT true
  reliability_score   INTEGER DEFAULT 50    -- 0..100
```

`reliability_score` starts at 50. Increments when a donor fulfills a match; decrements when marked as a no-show. Used as a tie-breaker in matching.

### 5.3 `requests`

```sql
requests
  id                  UUID PK
  requester_id        UUID FK → users.id
  blood_group         TEXT NOT NULL
  units_required      INTEGER NOT NULL DEFAULT 1
  urgency_level       TEXT NOT NULL         -- 'normal' | 'high' | 'critical'
  note                TEXT                  -- structured: "[BloodBank: <name> | <city>, <state>]\n<clinical note>"
  status              TEXT DEFAULT 'open'   -- 'open' | 'matched' | 'fulfilled' | 'cancelled'
  created_at          TIMESTAMPTZ
```

**Design note:** the request has no foreign key to a hospital table. The destination blood bank is denormalized into the `note` field as a `[BloodBank: ...]` prefix. This was an intentional simplification — the project does not maintain its own hospital registry, and the e-Raktosh-sourced static dataset is the canonical source.

### 5.4 `matches`

```sql
matches
  id              UUID PK
  request_id      UUID FK → requests.id
  donor_id        UUID FK → users.id
  match_score     INTEGER        -- 0..100, computed by create_blood_request RPC
  response_status TEXT DEFAULT 'pending'  -- 'pending' | 'accepted' | 'declined'
  created_at      TIMESTAMPTZ
  responded_at    TIMESTAMPTZ
```

### 5.5 `donations`

```sql
donations
  id                  UUID PK
  request_id          UUID FK → requests.id
  donor_id            UUID FK → users.id
  completion_status   TEXT NOT NULL   -- 'completed' | 'no_show'
  recorded_by         UUID FK → users.id  -- the requester who marked the outcome
  created_at          TIMESTAMPTZ
```

A donation row is created **after** the donor has physically shown up and the requester confirms the outcome. This separates "intent to help" (match) from "actually helped" (donation).

### 5.6 RPC functions (the only writable surface)

```sql
create_blood_request(p_blood_group, p_units, p_urgency, p_hospital_id, p_note)
  → returns request UUID
  → inserts request row
  → runs matching algorithm (see §6)
  → inserts top-N matches
  → returns the new request id

respond_to_match(p_match_id, p_response)
  → updates matches.response_status
  → if 'accepted' on first accept, request.status = 'matched'

mark_donation_outcome(p_request_id, p_donor_id, p_outcome)
  → inserts a donations row
  → if 'completed': updates donor.last_donation_date,
                     increments reliability_score,
                     request.status = 'fulfilled'
  → if 'no_show': decrements reliability_score
```

All three functions are `SECURITY DEFINER` so the matching algorithm can write to `matches` on behalf of the calling user without requiring per-donor INSERT grants.

---

## 6. Matching Algorithm (the heart of the system)

When `create_blood_request` runs, the RPC scores every eligible donor in the platform:

```
For request R:
  candidates = []
  for each donor D where
       D is in donor_profiles
    AND D.blood_group IN compatible_donors_to[R.blood_group]
    AND D.availability = true
    AND (D.last_donation_date IS NULL
         OR D.last_donation_date < today - 90 days)
    AND D.city = R.requester.city      -- city match, not radius
  :
    score = 100
          - 0                                     // distance (we use city equality)
          + reliability_normalized(D.reliability_score)  // 0..20 boost
          - penalty_for_recent_donation           // 0..10 if last donation < 180d
    candidates.push({donor: D, score})

  candidates.sort by score DESC
  top = candidates[:5]    -- hard cap of 5 match notifications per request

  for each c in top:
    insert into matches (request_id, donor_id, match_score)
```

**Compatibility matrix** (the canonical whole-blood table):

| Donor blood | Can donate to |
|---|---|
| O− | All groups |
| O+ | O+, A+, B+, AB+ |
| A− | A−, A+, AB−, AB+ |
| A+ | A+, AB+ |
| B− | B−, B+, AB−, AB+ |
| B+ | B+, AB+ |
| AB− | AB−, AB+ |
| AB+ | AB+ |

This is whole-blood only. Component requests (plasma, platelets) are not in scope.

**Why no radius search:** the platform uses **city equality** rather than PostGIS radius queries. This keeps matching O(n) over a small donor pool, and matches the user mental model ("notify donors in my city"). Radius search would require geocoding the requester's address on every request, which the project does not do.

---

## 7. The Two-Stage Request Flow

The requester dashboard implements a deliberate **two-stage** workflow before allowing a donor request to be submitted:

**Stage 1: Check the directory first**
The requester sees a search panel for the national blood-bank directory. They pick a blood group and a city. The system displays matching blood banks for that city (with district and state fallbacks). The implicit message: "Have you contacted a blood bank yet?"

**Stage 2: Escalate to donor request**
Only if the requester chooses "Need donor assistance immediately" do they advance to the request form. This is the only path that creates a `requests` row.

This is the project's answer to the e-Raktosh pattern of letting anyone broadcast a request without checking physical supply first. By inserting a directory check in the flow, LifeLink encourages requesters to try the existing supply chain before mobilizing volunteers.

---

## 8. The Blood-Bank Dataset

The platform ships with a static JSON file at `/public/data/blood_banks.json` containing 4,617 blood-bank records sourced from e-Raktosh. Each record has:

```
{
  id, name, state, district, city, address, pincode,
  contactNo, mobile, helpline, email, website,
  nodalOfficer, contactNodal, mobileNodal, emailNodal, qualNodal,
  category,          // 'Government' | 'Charity' | 'Private'
  hasComponent,      // boolean — has component separation facility
  hasApheresis,      // boolean — has apheresis capability
  serviceTime,       // string — "24X7" or hours
  licenseNum,
  lat, lng,          // coordinates (when available)
  isValidCoord,
  facilityType,      // 'Blood Bank' | 'Blood Component Storage Centre'
  inventory: { aPos, aNeg, bPos, bNeg, abPos, abNeg, oPos, oNeg,
               lastUpdated, availabilityStatus, sourceText }
}
```

The dataset is read-only at runtime. It is used in three places:
1. The public **Network Section** on the homepage (map + directory listing).
2. The requester dashboard's **Stage 1 directory check**.
3. The Super Admin's **National Blood Banks** workspace (full directory browser with filters).

The dataset is regenerated offline from the e-Raktosh feed and committed to the repo. The platform never writes to it.

---

## 9. Security Model

### 9.1 Authentication
- Supabase Auth with email + password.
- Email verification is **required** before login (`email_confirmed_at` is checked in `signIn`).
- No OAuth providers, no passwordless flows, no phone OTP.

### 9.2 Authorization — Row Level Security
RLS is enabled on every public table. The full policy set is in the Supabase migration files; the key rules:

- **`users`** — anyone authenticated can SELECT their own row; INSERT is via trigger on signup; no UPDATE except own row.
- **`donor_profiles`** — the donor can SELECT/UPDATE their own row; the `create_blood_request` RPC (SECURITY DEFINER) can SELECT all rows for matching.
- **`requests`** — the requester can SELECT their own requests; matched donors (via `matches.donor_id = auth.uid()`) can SELECT the requests they were matched to. No UPDATE except status transitions through the RPCs.
- **`matches`** — the matched donor can SELECT their own matches and UPDATE `response_status` via `respond_to_match` RPC.
- **`donations`** — the requester can INSERT outcomes for their own requests via `mark_donation_outcome` RPC; no other access.

The **defense in depth** pattern: ProtectedRoute.jsx checks `userProfile.role` at the route level to redirect users to their own dashboard, but the database is the actual security boundary.

### 9.3 What is **not** exposed
- Donor phone numbers are not shown to requesters until the donor has **accepted** the match (the requester then sees `m.users.phone`).
- Donor exact location is not stored or exposed.
- The e-Raktosh-sourced blood-bank dataset is public by design (it is already public on the e-Raktosh portal), so no privacy concern there.
- Email addresses are not shown to other users anywhere in the UI.

---

## 10. Frontend Routes (actual)

| Route | Audience | Page |
|---|---|---|
| `/` | Public | Home (hero, services, network, compatibility, trust, FAQ, CTA) |
| `/login` | Public | Sign in |
| `/register` | Public | Role selection + signup form |
| `/dashboard/donor` | Donor | My profile, availability toggle, pending match requests, donation history |
| `/dashboard/requester` | Requester | My requests, two-stage create flow, accepted donors, outcome recording |
| `/dashboard/super-admin` | Super Admin | Platform metrics, blood-bank directory browser |
| `/style-guide` | Internal | Design system reference |

No public `/directory/:id` page — blood banks are surfaced through the homepage network section and the super-admin table, not as a standalone public page.

---

## 11. Design System

A single design system lives in `src/index.css` as CSS custom properties (theme tokens) and `tailwind.config.js` as Tailwind extensions:

- **Colors** — `color-primary` (LifeLink red), semantic colors for status (success, warning, danger, info).
- **Surface** — `bg-canvas`, `bg-surface`, `bg-surface-secondary`, `bg-navbar` (4 elevation levels).
- **Typography** — system sans-serif stack, 3 font weights (regular, bold, extrabold).
- **Spacing** — Tailwind defaults; sections use `clamp()` for fluid padding.
- **Theme** — light + dark, toggled via `data-theme` on `<html>`, persisted in `localStorage`.

There is a `StyleGuide.jsx` page that documents every component and token. The page is auth-gated (not part of the public site).

---

## 12. Build & Deployment

- **Build:** `npm run build` → static `dist/` directory (Vite).
- **Hosting:** any static host (Vercel, Netlify, Cloudflare Pages, S3+CloudFront).
- **Backend:** Supabase managed Postgres + Auth. No application server.
- **CI:** not configured; deploy by pushing the `dist/` artifact.

---

## 13. What LifeLink Intentionally Does Not Do

To keep the scope tractable for a CEP project, the following are **explicitly out of scope**:

- ❌ No real-time stock tracking (the e-Raktosh `inventory` block in the dataset is included for reference but not queried by the matching algorithm).
- ❌ No SMS / push notifications (email verification is the only transactional email).
- ❌ No hospital accounts or hospital-side dashboards (hospitals are data, not users).
- ❌ No component-level matching (whole blood only).
- ❌ No donation camps or event scheduling.
- ❌ No payment or financial transaction.
- ❌ No medical crossmatch — the compatibility matrix is informational, the actual transfusion decision is made by the blood-bank medical team.

---

## 14. Summary

LifeLink is, in one line: a **3-role coordination platform** (Donor, Requester, Super Admin) backed by **5 Postgres tables** and **3 RPC functions**, fronted by a static React SPA, with the hospital/center problem pre-solved by a static dataset instead of a runtime user type.

The architectural choices that shape everything else:

1. **Hospitals are not users.** They are entries in a read-only JSON dataset. This removes a whole class of onboarding, verification, and trust problems.
2. **The database is the security model.** All authorization is in RLS policies. The SPA does not gate data — the database does.
3. **Matching is a server-side RPC, not a client-side query.** All business logic for creating requests and computing matches lives in `create_blood_request` and friends. The client just calls them.
4. **The dataset is the directory.** There is no `/directory` route or crowdsourced data. The directory is the e-Raktosh JSON, baked in at build time.
5. **Two-stage request flow.** Requesters must look at the directory before they can create a donor request. This is the product's one structural nudge toward checking existing supply first.
