# LifeLink — Design Baseline (Phase 0)

Status: PROTECT CURRENT PRODUCT — no UI code changed. Read-only inspection completed.
Repo: D:\CEP\CEP\lifelink-app (7b41090)
Project: LifeLink (React + Vite + Tailwind + Supabase)

## 1. What Must NOT Change

### Existing Visual Identity (preserve exactly)
- Primary brand: LifeLink red (existing component color references)
- Background: neutral / very light (current Tailwind theme)
- Typography: existing Tailwind hierarchy (do not replace with decorative font)
- Cards: existing card styles (HeroMetricsCarousel, ServicesTabs, etc.)
- Navigation: useHomeNav hook + navbar patterns
- Pledge flow: PledgeFormMultiStep + CertificatePage (security-critical; UI must not break)
- Dashboards: Donor/Requester/Organizer/SuperAdmin — all functional; only visual polish allowed
- Blood camps: BloodCampsPage
- Directory: blood-bank directory
- Auth: Login/Register/ProtectedRoute

### Existing Design System (do not discard)
- Tailwind CSS utility-first system (existing config)
- Component library already in src/components/ (reusable)
- Design tokens implicit in Tailwind config (not formal Figma variables yet — Phase 3 will add)
- No existing Figma design file (new file required for Phase 2)

### Security / Function Boundaries (do NOT break during redesign)
- RLS policies (pledges, users, donor_profiles, camps, donations, matches)
- Security-definer RPCs (create_pledge, get_certificate_by_number, etc.)
- Auth trigger (handle_new_user — FIXED, verified live)
- Edge function (send-pledge-certificate — token-validated)
- No database changes permitted from design work

## 2. Current Routes (App.jsx — 10 routes, preserved)
/ , /login , /register , /pledge , /pledge/certificate , /camps , /dashboard/donor , /dashboard/requester , /dashboard/organizer , /dashboard/admin

## 3. Existing Visual Problems (to address in redesign — NOT to break)
- Hero metrics carousel exists but could be more structured
- Services tabs / sections could use tighter hierarchy
- Blood search / directory could be more data-first
- Dashboard cards could use consistent depth/shadow
- Background is plain; subtle depth can be added (not decoration)
- Typography hierarchy consistent but could be refined
- No formal Figma component library — design-to-code gap exists

## 4. Design Direction (Phase 1 — approved)
"Premium Medical Infrastructure" — NOT generic SaaS/AI/crypto/web3.

Rules:
- Preserve LifeLink red anchor
- Use neutral/off-white backgrounds
- Subtle depth only (restrained shadows, small motion)
- Sophisticated typography (clear hierarchy, not decorative)
- Whitespace deliberate
- Every decorative element must serve usability or trust
- No blue/purple drift; no giant 3D; no excessive glassmorphism; no gradients
- Data first (blood availability, donor reliability, camp status)
- Accessibility (contrast, focus, reduced-motion, semantic hierarchy, color-independent status)

## 5. Phase 2 — Figma File Plan (pending approval before coding)
Create dedicated Figma file with 12 pages (see prompt Phase 2):
01 Cover / Brand  02 Design Tokens  03 Components  04 Homepage  05 Blood Search  06 Donor Dashboard  07 Requester Dashboard  08 Blood Camps  09 Directory  10 Responsive  11 Prototype / Interactions  12 Developer Handoff

## 6. Implementation Order (after Figma approval — Phase 15)
Figma → Tokens → Components → Existing React → Page
NOT: "freestyle CSS from screenshot"

## 7. What This Document Protects
- No UI code modified (Phase 0 complete)
- Graphify output preserved (graphify-out/ gitignored)
- All existing components preserved (will be mapped to Figma components, not replaced blindly)
- Security controls untouched (separate audit complete; no changes from design)
- No database changes permitted

## 8. Approval Required Before Next Phase
User must approve:
- Phase 1 design direction (premium medical infrastructure)
- Phase 2 Figma file creation (pages 01-12)
- Phase 3 token values (red + neutrals + spacing + shadow scale)
Only then proceed to Phase 4 (components) → Phase 5 (homepage) → etc.

## 9. Constraints (strict — from prompt)
DO NOT:
- redesign into generic SaaS
- use random gradients / blue-purple drift
- add unnecessary 3D / giant hero objects
- replace working components without reason (rebuild only after component mapping)
- change business logic / security logic / routes / DB
- invent fake statistics / fake blood availability / fake donor profiles
- rely solely on red/green for status indicators
- skip accessibility

DO:
- preserve LifeLink identity
- use Figma components/variables properly
- prototype before implementing
- implement only after design approval
- map components to existing code (not freestyle)
- maintain existing functionality exactly
