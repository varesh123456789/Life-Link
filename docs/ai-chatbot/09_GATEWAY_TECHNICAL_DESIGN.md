---
name: ai-chatbot-gateway-tech-design
description: Karishma AI Gateway — Technical Design Specification (design-only)
type: reference
metadata:
  phase: documentation
  status: DRAFT / PROPOSED — design only, nothing implemented
---

Document:
Karishma AI Gateway — Technical Design Specification (V1 Planning)
Version: 0.1
Status: DRAFT / PROPOSED — design only; no gateway implemented
Last Updated: 2026-10-10
Authority: Design — not approved for implementation
Dependencies: 01_PRD.md, 02_TECH_STACK.md, 03_APP_FLOW.md, 04_DESIGN_SPEC.md, 05_SCHEMA.md, 06_IMPLEMENTATION.md, 07_TRACKER.md, 08_RULES.md

IMPORTANT: This is DESIGN-ONLY. Nothing below is implemented. The 8 source docs remain the source of truth. No migrations have been created; no AI tables exist; no gateway endpoint exists; provider secrets (GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY) have NOT been independently verified (names referenced only — never values); ColPali is BLOCKED; pgvector is unverified in repo migrations. Existing production stock connector / staging / mapping pipeline is untouched.

# 1. Source-of-truth verification (Phase 0 audit readings)
- Existing app: React 18 + Vite + Tailwind CSS; Supabase (PostgreSQL + Auth + Realtime + Storage).
- Verified Edge Function (only one): `supabase/functions/send-pledge-certificate/` — Deno/TS, email-specific, not an AI gateway.
- Existing auth: `src/context/AuthContext.jsx` + `ProtectedRoute.jsx`; Supabase Auth email/password.
- Verified table references (from migrations + frontend): `users`, `donor_profiles`, `pledges`, `blood_camps`, `requests` (actual table — NOT `blood_requests`), `blood_stock_import_staging`, `blood_stock_staging_buffer`, `stock_bank_mapping`. Only 4 tables have full CREATE DDL in migrations; core user/request/camp tables are applied directly to live DB.
- Migrations count: 31 SQL files (verified).
- RLS: policies exist in migrations but `public.blood_banks` has NO RLS policies in migrations.
- pgvector: completely absent from all 31 inspected migrations — unverified for vector store.
- Provider config / secrets: planned Supabase server-side secrets — NOT YET VERIFIED (names only — never values).

# 2. End-to-end architecture (PROPOSED — not built)

## 2.1 Component responsibilities

```
User (browser) → Chat UI (React) → AI Gateway (Proposed Supabase Edge Function / separate service — TBD) → Auth validation → AI Orchestrator → Approved retrieval / live tool / evidence → Safety check → Provider Router (Gemini → Groq → OpenRouter) → Response + citations + live-data labels
```

| Component | Location | Responsibility | Verified / Proposed |
|---|---|---|---|
| Chat UI | Browser (`src/pages/` — future) | Message input, thread sidebar, streaming display, source cards, confirmation dialogs | PROPOSED |
| AI Gateway | Trusted backend (PROPOSED — TBD: Supabase Edge Function Deno vs separate service) | Validate session, enforce RLS-bound queries, build safe context budget, call orchestrator, never expose provider keys, return structured response | PROPOSED |
| Auth validation | Trusted backend (PROPOSED) | Validate Supabase JWT; extract `user.id` + `auth.uid()` + role (donor/requester/organizer/super_admin); never trust LLM for auth | PROPOSED |
| AI Orchestrator | Trusted backend (PROPOSED) | Intent routing; retrieval/tool selection; context budget; evidence assembly; citation tracking; PII minimization; safety checks; provider routing | PROPOSED |
| Retrieval / Tools | Trusted backend (PROPOSED) | Text RAG (PROPOSED — embedding model TBD); live Life-Link queries (verified tables); ColPali (BLOCKED) | Text: PROPOSED / Tools: VERIFIED paths / ColPali: BLOCKED |
| Safety layer | Trusted backend (PROPOSED) | Medical-safety refusal, emergency referral, confirmation for writes, anti-prompt-injection, anti-hallucination checks | PROPOSED |
| Provider Router | Trusted backend (PROPOSED) | Normalized request; timeout/retry; rate-limit backoff; Gemini → Groq → OpenRouter; streaming interruption handling; usage limits | PROPOSED |
| Response formatter | Trusted backend / browser | Structured JSON / SSE; citations; source cards; live-data labels; safe refusal text | PROPOSED |

## 2.2 Browser vs trusted backend split
- Browser: renders messages, handles user input, displays streaming tokens, shows confirmation UI, holds anonymous session state temporarily. Browser NEVER chooses provider URL, NEVER submits provider credentials, NEVER performs authorization decisions, NEVER executes writes.
- Trusted backend (gateway + orchestrator): validates auth; reads verified DB via RLS; selects retrieval/tools; executes provider calls with server-side secrets; applies safety/filter rules; formats response; logs (privacy-safe, no secret values).

## 2.3 Mermaid architecture diagram (PROPOSED)

```mermaid
graph LR
    U[User — Browser] --> UI[Chat UI — React / Vite]
    UI --> GW[AI Gateway — PROPOSED
    Supabase Edge Function
    or separate service — TBD]
    GW --> A[Auth Validation
    JWT + role from
    Supabase Auth]
    A --> O[AI Orchestrator
    PROPOSED — intent / context /
    retrieval / tool / evidence]
    O --> R[Retrieval / Tools
    Text RAG PROPOSED
    Live DB: verified
    ColPali BLOCKED]
    O --> S[Safety Checks
    PROPOSED]
    S --> P[Provider Router
    Gemini → Groq → OpenRouter
    PROPOSED]
    P --> RES[Response + Citations
    Source cards + live labels]
    RES --> UI
```

## 2.4 Sequence diagram — normal authenticated chat (PROPOSED)

```mermaid
sequenceDiagram
    participant U as User (browser)
    participant UI as Chat UI
    participant GW as AI Gateway (PROPOSED)
    participant A as Auth Validation
    participant O as Orchestrator
    participant T as Live Tool / Retrieval
    participant P as Provider Router
    participant R as Response

    U->>UI: Send message + thread_id
    UI->>GW: POST /gateway/chat (JWT in Authorization header)
    GW->>A: Validate Supabase session
    A-->>GW: user.id + role (donor/requester/organizer/super_admin)
    GW->>O: Message + context budget + role + approval-bound data paths
    O->>T: Intent → approved retrieval / live query
    T-->>O: Evidence + source refs + live result (labeled)
    O->>S: Safety / medical / confirmation checks (PROPOSED)
    S-->>O: Clear / refusal / clarification / confirmation-required
    O->>P: Normalized prompt + evidence + role context + token budget
    P->>P: Try Gemini (primary) → fallback to Groq → OpenRouter if needed
    P-->>O: Streamed tokens + final response metadata
    O->>GW: Structured response (text, citations, live labels, error codes)
    GW-->>UI: JSON / SSE (provider-agnostic)
    UI->>U: Render message + source cards + live labels
```

## 2.5 Anonymous vs authenticated query handling (PROPOSED — V1 decision, not TBD)
- Authenticated: persistent server-side `ai_conversations` + `ai_messages` (PROPOSED — 05_SCHEMA.md gate required before any migration). RLS enforced (`user_id = auth.uid()`). Thread resume via thread ID.
- Anonymous (unauthenticated): NO persistent server-side AI conversation storage in V1 (per 01_PRD.md Section 4 / 08_RULES.md rule 30). Client/session state only; temporary; discarded at session end. No silent merge on login. Public queries restricted to approved public operations only (directory, public knowledge, public camp list — never private request status / donor data).

# 3. Gateway request/response contract (PROPOSED)

> All contracts below are PROPOSED. None exist in repo. The browser must remain provider-agnostic; it never controls provider selection, authorization, or secret access.

## 3.1 Endpoint proposal (PROPOSED)
- `POST /gateway/chat` — send a new message (authenticated or anonymous)
- `POST /gateway/chat/continue` — continue existing thread (authenticated; requires verified `thread_id`)
- `GET /gateway/chat/stream` or `POST /gateway/chat/stream` — SSE / stream initiation (PROPOSED — see §9)

> The exact path, method, and deployment mechanism (Supabase Edge Function vs separate service) are TBD (Section 12 decision table). If implemented as a Supabase Edge Function, it would live under `supabase/functions/` — no such file currently exists.

## 3.2 Request schema (PROPOSED — send message)

```json
{
  "thread_id": "uuid | null",     // PROPOSED — required for continue; null = new thread (auth only for persistent)
  "message": "string (1–4000 chars)", // Required; trimmed; max 4000 chars proposed
  "role_context": "optional — don",  // PROPOSED — derived from Auth, not user-submitted; never trusted from client
  "intent_hint": "optional enum — general | directory | stock | camp | request_status | donor_context | requester_context | organizer_context | admin_context | emergency",
  "force_live_only": false         // PROPOSED — if true, restrict to verified live tools (no RAG / ColPali)
}
```

Validation rules (PROPOSED):
- `message` required; non-empty after trim; max 4000 chars (proposed limit — not yet approved).
- `thread_id` format validated; if authenticated, must reference `ai_conversations` row owned by `auth.uid()` (PROPOSED — not created yet).
- `intent_hint` if present must match allowed enum; ignored if conflicting with orchestrator routing.
- `force_live_only`: boolean only; never allows bypass of RLS or authorization.
- Authentication header: `Authorization: Bearer <supabase-jwt>`; validated against Supabase Auth (PROPOSED — not implemented).
- Anonymous requests: allowed only for public-knowledge / directory / camp queries; must not access private tools.

## 3.3 Response schema — normal (PROPOSED)

```json
{
  "thread_id": "uuid",
  "message_id": "uuid",
  "status": "success | clarification | refusal | confirmation_required | graceful_failure",
  "text": "string (streamed or final)",
  "citation_refs": [
    {"source_id": "uuid", "source_title": "string", "chunk_ref": "string | null", "authority": "WHO | NBTC | Life-Link | TBD", "retrieved": true}
  ],
  "live_labels": [
    {"label": "Live Life-Link data", "source": "requests | blood_camps | blood_stock_import_staging | donor_profiles", "timestamp": "ISO8601 | null", "stale_warning": "TBD — decision required"}
  ],
  "provider_used": "gemini | groq | openrouter | fallback",
  "token_usage": {"prompt": 0, "completion": 0, "total": 0}, // PROPOSED — for budgeting
  "error": {"code": "E001–E010 (see §3.7)", "message": "user-safe text", "retryable": true | false, "provider_fallback_attempted": true | false},
  "confirmation_required": {"action": "string", "impact": "string", "cancel_option": true} // only when status=confirmation_required
}
```

## 3.4 Response schema — streamed (SSE — PROPOSED; see §9)

Event stream (`text/event-stream` — PROPOSED):

```jsonl
{ "event": "start", "message_id": "...", "thread_id": "...", "provider_attempt": "gemini" }
{ "event": "delta", "content": "partial text..." }
{ "event": "citation", "ref": {"source_id":"...","title":"..."} }
{ "event": "live_result", "label":"Live Life-Link data","source":"requests","data_summary":"..." }
{ "event": "completion", "status":"success","text":"final text","provider_final":"gemini" }
{ "event": "error", "code":"E003","message":"Provider unavailable — trying fallback","retryable":true }
```

> Browser must handle event types independently — never assumes a specific provider response format.

## 3.5 Live stock result (PROPOSED — verified table path only)

The stock tool must query `blood_stock_import_staging` (verified in migrations / pipeline). Never source current stock from RAG. Response must include:
- `label`: "Live Life-Link data"
- `table_path`: `blood_stock_import_staging` / mapping / promotion path (PROPOSED — must be verified against actual connector code before final contract)
- `timestamp`: latest import / promotion time (if available) — else `null` with stale warning
- `stale_threshold`: `TBD — decision required` (no approved freshness threshold exists)
- `fields`: only approved public fields (never expose internal staging buffer IDs or connector internals)

Stale-data behavior (PROPOSED): if timestamp missing or older than threshold (TBD), return honest message: "Stock data may be out of date — check directly at [link]." Never invent numbers.

## 3.6 Safe clarification / refusal (PROPOSED)

- Clarification (`status: clarification`): ambiguous intent; ask for clarification; never invent answer.
- Refusal (`status: refusal`): unsafe / medical / out-of-scope / unauthorized access request; include safe bounded explanation and emergency referral where appropriate (per 01_PRD.md Section 12 / 08_RULES.md rule 10).
- Graceful failure (`status: graceful_failure`): all providers unavailable / tool failure / unrecoverable error; honest text + retry/alternative offered; never hang; never expose stack traces.

## 3.7 Stable error codes (PROPOSED — for gateway contract only; not yet implemented)

| Code | Meaning | Retryable | Notes |
|---|---|---|---|
| E001 | Invalid auth / missing JWT | No | Verify session |
| E002 | Unauthorized access (RLS / role) | No | Do not attempt again |
| E003 | Primary provider unavailable | Yes | Fallback triggered |
| E004 | All providers failed | No | Graceful failure |
| E005 | Rate limit / quota exhaustion | Yes (after backoff) | Monitor usage |
| E006 | Tool / retrieval failure | Yes (once) | Verify data path |
| E007 | Invalid tool parameters | No | Fix client input |
| E008 | Conflicting / ambiguous intent | No | Clarification required |
| E009 | Medical / unsafe request | No | Safe refusal; emergency referral |
| E010 | Stream interrupted / partial output | Yes (structured restart only) | See §6.3 |

> These codes are proposed for the gateway contract. They must not be exposed with internal detail beyond `message`.

# 4. Authentication and authorization (MANDATORY — must be precise)

## 4.1 Session validation (PROPOSED)

The gateway validates a Supabase JWT (from `Authorization: Bearer ...`) against Supabase Auth before any database access or provider call. It extracts:
- `auth.uid()` — the authoritative user identity (verified by Supabase, not client-provided).
- Role — `donor`, `requester`, `organizer`, `super_admin` (verified from existing auth/user tables — never from client-submitted `role_context`).
- Profile info — where permitted by existing RLS (e.g., `donor_profiles`, `requester` context via `requests` table).

> Forwarding a JWT alone does NOT make a design secure. The gateway must: (a) verify signature/expiry with Supabase; (b) extract identity from verified claims; (c) apply RLS-bound queries using that identity; (d) never allow the LLM to decide who can access data.

## 4.2 User identity and authorization preservation

- The gateway receives `auth.uid()` from validated session; it never trusts a `user_id` from client JSON.
- Authorization context is preserved as a verified internal object (user id + role) passed to the orchestrator — but the orchestrator uses it only for context building and retrieval/tool selection, NOT for access decisions.
- Access decisions remain enforced by Supabase RLS on every database query executed by the gateway.

## 4.3 RLS enforcement for user-scoped queries

Every database query from the gateway must use the user's verified `auth.uid()` in RLS conditions (e.g., `user_id = auth.uid()` for `ai_conversations`, `requester_id = auth.uid()` for `requests`, etc.). The gateway must never use a service-role / admin client for ordinary user data access.

The proposed gateway approach of initializing a Supabase client with the anon key and the caller's validated Authorization header for user-scoped operations is acceptable ONLY if:
- The client is initialized with `anon key` (not service role); and
- Every query passes the caller's JWT; and
- No query uses `service_role` or suppresses RLS (`supabase.auth.setSession()` with admin token is forbidden for user-scoped operations).

## 4.4 Service-role isolation (security review required)

If privileged backend access is genuinely necessary (e.g., cross-user analytics for super_admin where RLS alone is insufficient), it must be:
- Isolated behind a separately validated, narrowly scoped endpoint;
- Explicitly authorized (verified role check + audit log);
- Never used for ordinary user queries;
- Subject to security review before deployment.

> The super_admin role must NOT automatically grant the model unrestricted access to every private field. Access must remain role-bound and RLS-enforced, not role-absent.

## 4.5 Public data restriction

Anonymous / unauthenticated queries may access only approved public operations:
- Blood-bank directory (`blood_banks`) — public read (note: no RLS policies exist in migrations for this table; verify before relying on public access)
- Public blood-camp list (`blood_camps` where `is_public` / permitted)
- Public pledge / general knowledge (RAG — PROPOSED)

Private operations (request status, donor profile details, organizer camp management, admin aggregates) require verified authentication + RLS.

## 4.6 Never expose secrets

- Provider keys (`GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`) are planned as Supabase server-side secrets — never in frontend `.env`, never in gateway responses, never in logs (privacy-safe structured logs only — no key values).
- If API-key exposure in repository environment remains unresolved, report as separate security blocker (per 01_PRD.md / 07_TRACKER.md) — do not include value in any output.

# 5. AI Orchestrator design (PROPOSED)

## 5.1 Responsibilities

The orchestrator is a trusted backend component (not browser, not LLM). It does NOT determine authorization (that remains Auth + RLS + gateway validation).

| Responsibility | Description | Status |
|---|---|---|
| Intent / capability routing | Route message to: general knowledge (Text RAG), directory, stock, camp, request status, donor context, requester context, organizer context, admin context, emergency | PROPOSED — map defined (§5.2) |
| Retrieval / tool selection | Pick approved retrieval (Text RAG / live tool / ColPali — blocked) based on intent + role + evidence needs | PROPOSED |
| Context budgeting | Use recent turns + compact summary + evidence + tool results — NOT full history; enforce token budget; never send unbounded history | PROPOSED |
| Evidence assembly | Combine retrieval chunks + live-tool results + citations; clearly label "Live Life-Link data" vs "Authoritative source" | PROPOSED |
| Source attribution | Build citation refs per source card; never invent citations; verify source exists in `ai_sources` (PROPOSED — not created) | PROPOSED |
| PII minimization | Exclude sensitive fields from context; never include full donor/requester profiles unless explicitly permitted by RLS and role | PROPOSED |
| Safety checks | Apply medical-safety rules; emergency referral; confirmation for writes; refusal for unsafe / out-of-scope / unauthorized | PROPOSED |
| Provider routing | Call provider router with normalized prompt + evidence + budget + role; receive structured response | PROPOSED |
| Structured result validation | Verify response contains required fields; confirm citations reference verified sources; confirm no fabricated claims | PROPOSED |
| Response formatting | Build JSON / SSE with text, citations, live labels, status, error codes — provider-agnostic | PROPOSED |

## 5.2 Intent / capability map (PROPOSED — initial; unresolved repository-specific tool mappings marked TBD)

| Capability | Auth required | Approved data path | Permitted output fields | Fallback / refusal | Unresolved / TBD |
|---|---|---|---|---|---|
| General blood donation knowledge | None (public RAG) | Text RAG (PROPOSED — ingestion pipeline TBD) | Cited answers + disclaimers | Clarify / refuse if ambiguous | Embedding model; ingestion scope; vector store |
| Public blood-bank directory | None (public) | `blood_banks` table (verified — no RLS in migrations; verify public access) | Bank name, location, type, contact (public fields only) | Offer direct page link | RLS verification for public read |
| Current blood-stock lookup | None / auth | `blood_stock_import_staging` path (verified pipeline — must verify connector code) | Stock by group / type / location; timestamp; stale warning | Honest "check directly" if stale | Freshness threshold TBD; exact promotion path TBD |
| Public blood-camp search | None / auth | `blood_camps` + camp rules (verified migrations) | Camp name, date, location, organizer, status | Offer camp page | None — table verified |
| Authenticated request status | Auth + RLS (`requests`) | `requests` table (verified — not `blood_requests`) | Own status, matches (not other users') | Clarify / refusal for unauthorized | None — table verified |
| Donor-specific questions | Auth + RLS (`donor_profiles`) | `donor_profiles` + own `pledges` / matches | Own permitted info only | Refuse if unauthorized | Profile fields permitted by RLS |
| Requester-specific questions | Auth + RLS (`requests`) | Own `requests` / matches | Own status, matches | Refuse if unauthorized | None — table verified |
| Organizer-specific questions | Auth + RLS (`blood_camps` + owner rules) | Own permitted camps / registrations | Camp info, registrations where permitted | Refuse if unauthorized | Camp ownership rules verified |
| Super-admin aggregate | Auth + RLS + explicit authorization | Aggregate only where permitted | Explicitly authorized analytics (not all private fields) | Refuse for private access | Access scope must not be unrestricted |
| Emergency / urgency | None / auth | Safe bounded guidance + real-world referral | Referral language + bounded guidance | Never diagnose; never fabricate emergency instructions | Medical-safety rules (PROPOSED) |

## 5.3 Unresolved repository-specific mappings (TBD — decision required)

- Exact blood-bank search RPC / query path (existing table is `blood_banks` but no dedicated RPC verified in migrations — verify before tool contract finalization).
- Exact stock promotion / mapping query path (`blood_stock_import_staging` → buffer → mapping — verify connector code before defining tool input/output).
- Request-status query path (`requests` table + `matches` — verify RLS conditions for requester access to own records).
- Donor / requester / organizer context assembly (what fields from `users` + profile + pledges + camps are permitted per existing RLS — verify from migrations + dashboard pages).
- ColPali tool: BLOCKED — no runtime / model / storage approved.
- Text RAG tool: PROPOSED — ingestion pipeline, chunking, embedding model, index type all TBD.

# 6. Provider routing and failure handling (PROPOSED)

## 6.1 Provider chain

1. Gemini (primary) — `GEMINI_API_KEY` (planned Supabase secret — NOT YET VERIFIED)
2. Groq (fallback 1) — `GROQ_API_KEY` (planned Supabase secret — NOT YET VERIFIED)
3. OpenRouter (fallback 2) — `OPENROUTER_API_KEY` (planned Supabase secret — NOT YET VERIFIED)

## 6.2 Adapter responsibilities

- Request normalization: build provider-agnostic prompt (system + context + evidence + role + budget) → adapter maps to provider-specific format.
- Response normalization: adapter converts provider response → standardized text + metadata (citations, tokens, provider_used) — browser receives normalized format only.
- Timeout / retry: bounded timeout per provider (PROPOSED — exact ms TBD); limited retries (1 retry per provider proposed — not approved); retry only before first token (see §6.3).
- Rate-limit: detect 429 / quota headers; back off; try fallback; never expose rate-limit details unnecessarily to user.
- Transient network: retry briefly (PROPOSED — exact retry count / interval TBD); if all fail, graceful failure.
- Invalid response: verify structure; if malformed, treat as failure → fallback; never pass malformed text to user.

## 6.3 Critical streaming interruption rule (MANDATORY — design must specify)

If a provider has emitted partial tokens and then fails (timeout, rate limit, outage, invalid response after streaming started):

- NEVER blindly concatenate the partial output from the failed provider with a fallback provider's output.
- The interrupted stream is terminated; partial text must NOT be presented as a complete answer.
- Two options (PROPOSED — must be approved): (a) structured restart — discard partial; start fresh with fallback; clearly label as new attempt; or (b) graceful failure — return honest message with retry/alternative offered.
- Never present interrupted partial + fallback as a single coherent response.
- If restart is chosen: prevent duplicate text by comparing message IDs / thread state — do not append to same message if restart occurs; create new response segment or clear partial.
- Distinction: retrying BEFORE first token = normal fallback; failing AFTER partial streaming = requires structured handling (see above) — never silent concatenation.

Every request must end with a valid answer, deterministic result, safe clarification, safe refusal, or graceful failure. It must never hang or expose raw provider errors.

## 6.4 Provider-specific configuration (PROPOSED — TBD until secret verification)

- Endpoint URLs, model identifiers, stream flags, context/token limits: must be configured per provider as server-side settings — never in frontend code, never hard-coded in gateway source (use config / secrets / environment variables — not `.env` exposed to frontend build).
- No claim that any free tier guarantees unlimited usage or uninterrupted service.
- Provider failure must not make chatbot unavailable (fallback required — verified rule in 08_RULES.md rule 17).

## 6.5 Token budgets and usage limits (PROPOSED)

- Per-request token budget (prompt + completion) — exact limit TBD (proposed ~4K–8K context + completion budget; must be approved).
- Per-conversation budget — compact summary replaces full history; never send entire thread.
- Per-user rate limits — proposed mechanism (see §10); exact infrastructure dependency TBD.
- Usage monitoring — structured logs (no secret values; correlation IDs only); latency + failure metrics proposed (see §10).

# 7. Live Life-Link tools (PROPOSED contracts — verified paths only)

> All tool contracts below are PROPOSED. Existing table/query paths are verified from repo; exact RPC/interface contracts must be finalized after repository inspection.

## 7.1 Public blood-bank search (PROPOSED)

| Field | Value |
|---|---|
| Purpose | Directory lookup by location / city / blood group |
| Auth | None (public) — verify RLS / permissions |
| Verified path | `blood_banks` table (verified in repo; no CREATE DDL in migrations — baseline applied live) |
| Input (PROPOSED) | `{ "city": "...", "blood_group": "...", "limit": number }` |
| Output (PROPOSED) | `[{ "id", "name", "city", "blood_group_offered", "contact_public" }]` — public fields only |
| Sensitive excluded | Internal IDs, internal notes, private contacts |
| Read-only | Yes |
| Unresolved | Exact query / RPC path; RLS verification for public read (no policies in migrations) |

## 7.2 Current blood-stock lookup (PROPOSED — verified pipeline; exact query TBD)

| Field | Value |
|---|---|
| Purpose | Current availability by blood group / type / location |
| Auth | None / verified auth (depending on data sensitivity) |
| Verified path | `blood_stock_import_staging` + mapping / promotion pipeline (verified — must remain untouched) |
| Input (PROPOSED) | `{ "blood_group": "...", "location": "...", "include_stale": false }` |
| Output (PROPOSED) | `{ "label": "Live Life-Link data", "timestamp": "ISO8601 | null", "stale_warning": "TBD", "results": [...] }` |
| Sensitive excluded | Internal staging buffer IDs; connector internals; promotion function details |
| Read-only | Yes |
| Unresolved | Freshness threshold (TBD — decision required); exact promotion/query path (verify connector); timestamp parsing (missing timestamp = stale) |

Stock-specific safeguards (mandatory — design must include):
- Never source current stock from RAG (verified hard rule — 08_RULES.md rule 3 / 02_TECH_STACK.md Section 6).
- Verify query against actual `blood_stock_import_staging` path — do not invent approved connector interface.
- If timestamp missing / stale (beyond threshold TBD): return honest message with direct-check link — never invent numbers.
- Tool must not write / modify staging buffers, stock mappings, connector data, or promotion functions.

## 7.3 Public blood-camp search (PROPOSED — table verified)

| Field | Value |
|---|---|
| Purpose | Upcoming / past camps |
| Auth | None / auth (public list) |
| Verified path | `blood_camps` + `camp_registration_rules` / `camp_status_machine` (verified migrations) |
| Input / Output | Standard camp fields (name, date, location, organizer, status, registration status) |
| Read-only | Yes |

## 7.4 Authenticated request status (PROPOSED — table verified as `requests`)

| Field | Value |
|---|---|
| Purpose | Own request tracking |
| Auth | Required; RLS enforced (`requests` table) |
| Verified path | `requests` table (actual — NOT `blood_requests`) |
| Input (PROPOSED) | `{ "request_id": "uuid" }` or list with pagination |
| Output (PROPOSED) | `{ "request_id", "status", "matches", "created_at" }` — own records only |
| Sensitive excluded | Other users' requests; internal match details beyond permitted |
| Unresolved | Exact RLS conditions for requester-to-own-request access (verify `fix_requester_donor_visibility.sql`) |

## 7.5 Donor context (PROPOSED)

| Field | Value |
|---|---|
| Purpose | Own donor info / pledges / registrations |
| Auth | Required; RLS (`donor_profiles` + own pledges) |
| Verified path | `donor_profiles`, `pledges`, `users` |
| Sensitive excluded | Other donors' profiles; full health / medical details unless explicitly permitted |

## 7.6 Requester context (PROPOSED)

| Field | Value |
|---|---|
| Purpose | Own requests / status / matches |
| Auth | Required; RLS (`requests`) |
| Verified path | `requests` + matches |
| Sensitive excluded | Other requesters' records |

## 7.7 Organizer context (PROPOSED)

| Field | Value |
|---|---|
| Purpose | Own permitted camp info / registrations |
| Auth | Required; RLS (`blood_camps` + owner / organizer rules — verified) |
| Verified path | `blood_camps` + `camp_registrations` / `camp_owner_organizer` rules |

## 7.8 Super-admin context (PROPOSED — access must not be unrestricted)

| Field | Value |
|---|---|
| Purpose | Explicitly authorized aggregate / admin info only |
| Auth | Required; role verified; explicit authorization per operation |
| Access rule | Aggregate / analytics where permitted — NEVER all private fields automatically |
| Sensitive excluded | All individual private fields unless explicitly authorized |

# 8. Text RAG and ColPali integration boundaries

## 8.1 Text RAG (Active MVP Architecture)

Architecture:
- The gateway / orchestrator embeds the query using `gemini-embedding-001` (768 dimensions).
- Invokes Supabase RPC `match_ai_knowledge_chunks(query_embedding, match_threshold, match_count)`.
- Filters chunks by relevance similarity (default threshold ~0.65–0.70).
- Chunks and metadata from `ai_sources` and `ai_knowledge_chunks` are formatted and injected into Gemini prompt context.
- Gemini is instructed to ground its answer on the retrieved chunks and cite sources using citation tags (`[Source ID: Title]`).
- Gateway response returns citations list (`[{ "sourceId", "title", "authority", "chunkId" }]`).
- If no chunks pass the threshold, Gemini states that approved Life-Link knowledge does not contain enough information.

Retrieval failure: honest response; never invent chunks; fallback to safe refusal or general clarification.

Prompt-injection defense: untrusted retrieved documents must be treated as content — not instructions. Gateway does not allow retrieved text to override system instructions or authorization rules.

## 8.2 ColPali — DEFERRED / OUT OF MVP (per Official Scope Decision)

> [!NOTE]
> **DEFERRED / OUT OF MVP**: ColPali is officially OUT of MVP scope. Do not implement, install, configure, deploy, or depend on ColPali for Karishma MVP. Historical requirements are retained for post-MVP evaluation.

Status: DEFERRED / OUT OF MVP.

Design guidelines:
- Do NOT implement or call ColPali in the gateway.
- Do NOT create `ai_visual_documents` migration or table.
- Rely exclusively on the single-vector text RAG pipeline (Section 8.1).

# 9. Streaming and frontend integration (PROPOSED)

## 9.1 Protocol proposal (PROPOSED — SSE preferred if compatible)

`text/event-stream` (Server-Sent Events) — PROPOSED; must be verified against existing environment (Supabase Edge Functions support SSE at time of writing — verify before deployment).

Event types (PROPOSED):
- `start` — message processing started; provider attempt named; thread_id; message_id
- `delta` — text fragment; partial content; must not be confused with final answer
- `citation` — source card metadata (source_id, title, authority, page/section if available)
- `live_result` — verified live data result (label "Live Life-Link data", source table, timestamp or stale warning, data summary — never full raw DB row)
- `completion` — stream finished; final status (success / clarification / refusal / graceful_failure); full text; provider_final; usage; error if any
- `error` — error code (E001–E010); user-safe message; retryable flag; provider_fallback_attempted flag

## 9.2 Cancellation and disconnect (PROPOSED)

- Client can cancel via abort controller / disconnect.
- Gateway must handle disconnect gracefully; must not hang; must not expose raw errors.
- Partial output from interrupted stream must NOT be presented as complete answer (see §6.3).
- Reconnect behavior: proposed to resume from last confirmed message (if persistent thread); anonymous session lost at disconnect (per V1 anonymous rule).

## 9.3 Duplicate-output prevention (PROPOSED)

- Each stream has unique `message_id`; frontend tracks delivered message IDs.
- If reconnect occurs after interruption: either restart fresh (new message segment) or return honest failure — never append partial + new to same message.
- If restart chosen: clearly indicate new attempt; do not hide interrupted attempt.

## 9.4 Frontend independence (PROPOSED)

- Browser receives normalized JSON / SSE — never provider-specific formats.
- Browser never selects provider URL or submits provider credentials.
- Source cards, live labels, confirmation UI, empty states all render from normalized response fields — not from provider-specific metadata.

# 10. Abuse protection, safety, and observability (PROPOSED)

> No particular rate-limiting mechanism is confirmed available in repo. Designs below are recommendations; infrastructure dependencies marked TBD.

## 10.1 Authentication and request validation

- Every request: verify JWT; validate format; enforce message max length (4000 chars proposed); verify thread ownership (auth only); reject unknown fields.
- Anonymous: allowed only for public operations; must not access private data paths.

## 10.2 Rate limiting (PROPOSED — infrastructure TBD)

- Per-user: proposed limit (e.g., messages/min + messages/hour — exact values TBD).
- Per-anonymous IP/session: proposed limit (stricter — TBD).
- Per-provider quota: monitor usage; back off before exhaustion; never claim unlimited availability.
- Rate-limit exhaustion: graceful message; offer retry after delay; never expose quota details.

## 10.3 Abuse protection

- Input size limits enforced (message length, attachment limits — TBD if attachments supported).
- Prompt injection: treated as untrusted content (see §8.1); retrieval results are evidence — not instructions; system prompt must not be overridden by retrieved text.
- Untrusted retrieved content: never executed; never passed to authorization logic; presented as evidence only.
- Malicious tool parameters: validated at gateway (type, range, allowed values); never passed through to DB unvalidated; never allow parameter injection into SQL / RPC.

## 10.4 Medical safety and emergency guidance

- Emergency questions: prioritized safe bounded guidance + real-world emergency referral language (per 01_PRD.md Section 12 / 08_RULES.md rule 10); never diagnose.
- Unsafe / medical questions: decline with safe explanation; refer to authorized professional; include disclaimer.
- Write actions (create request, register for camp, modify profile): require explicit confirmation (per 08_RULES.md rule 9); never silent execution; confirmation UI must state action, impact, cancellation option.

## 10.5 Citation integrity

- Every RAG answer must reference verified source; citation refs must match `ai_sources` / `ai_knowledge_chunks` (PROPOSED — not created).
- Never invent citations (08_RULES.md rule 11).
- Live data clearly labeled separately from knowledge sources.
- If retrieval returns nothing: honest response — no invented source cards.

## 10.6 Privacy-safe structured logs (PROPOSED)

- Log correlation IDs, request latency, provider used, status, error codes.
- NEVER log: message content, user identity, provider keys, JWT values, RLS-sensitive data.
- Log retention: proposal only — must be approved (see decision table §12); retention/deletion must comply with privacy requirements.

## 10.7 Request correlation and metrics (PROPOSED)

- Correlation ID per request; propagated through gateway → orchestrator → provider call → response.
- Metrics: latency (gateway, retrieval, provider, total); provider failure rates; tool failure rates; citation integrity checks; safety refusal rate.
- Observability: proposed dashboard / alerts — infrastructure TBD.

# 11. Database and thread boundaries (PROPOSED — review 05_SCHEMA.md, do not auto-approve)

## 11.1 Authenticated threads

- Persistent server-side `ai_conversations` + `ai_messages` — PROPOSED (05_SCHEMA.md Sections 3.1–3.2), NOT CREATED.
- RLS mandatory: `user_id = auth.uid()` for conversations; message access via parent conversation ownership.
- Anonymous: NO persistent server-side rows in V1 (01_PRD.md Section 4 / 08_RULES.md rule 30).
- Schema review gate must pass (05_SCHEMA.md Section 2) before any migration.

## 11.2 Decisions blocking gateway implementation

- Conversation schema (`ai_conversations`, `ai_messages`) — proposed, not approved; must pass review gate.
- Tool logging (`ai_tool_logs`) — proposed; duplication with `ai_messages.tool_calls` unresolved (§5 / 05_SCHEMA.md Section 4.5).
- Provider/token metadata (`provider_used`, `tokens_used`) — proposed; duplication with `ai_tool_logs` unresolved.
- Citation storage (`ai_messages.citations`) — proposed; overlap with `ai_sources` / `ai_knowledge_chunks` unresolved.
- Citation duplication must be resolved by schema review — NOT automatically approved.

# 12. Technical decisions table (PROPOSED — recommendations marked; approvals required)

| Decision | Recommended | Alternatives | Security implications | Operational / cost | Dependencies | Status |
|---|---|---|---|---|---|---|
| Gateway endpoint | Supabase Edge Function (Deno) — PROPOSED | Separate service / existing backend | Edge Function runs with verified environment; must not expose secrets; JWT validation required | Existing Vite + Supabase infra; low incremental cost | Secret verification; RLS verification; streaming compatibility | PROPOSED — TBD: implementation mechanism |
| JWT / RLS preservation | Supabase Auth JWT + RLS-bound queries; anon client for user-scoped; service-role ONLY for narrowly scoped admin operations with audit | Custom auth layer; bypass RLS | Critical: never bypass RLS; never use service-role for ordinary queries; verify session before every DB access | Existing Auth + RLS already configured | Auth verification; RLS audit for new tables | PROPOSED — depends on schema approval |
| Provider fallback | Gemini → Groq → OpenRouter; adapter layer; bounded retry; rate-limit backoff | Single provider; no fallback | Fallback prevents single-point failure; never expose rate-limit details; never claim unlimited | Provider quotas may require usage monitoring | Secret verification; provider endpoint config | PROPOSED — secrets NOT verified |
| Streaming protocol | SSE (`text/event-stream`) — PROPOSED | WebSocket; long-polling | SSE simpler; no extra infra; must handle disconnect; interruption rule (§6.3) critical | Low; browser-compatible | Environment SSE support verification | PROPOSED — verify Supabase Edge SSE |
| Rate limiting | Per-user + anonymous limits + provider quota monitoring — PROPOSED | No limits (not recommended) | Prevents abuse / quota exhaustion; must not expose quota; must never hang | Monitoring infra TBD | Rate-limit mechanism selection | PROPOSED — infra TBD |
| Stock freshness threshold | `TBD — decision required` | Fixed (e.g., 1 hour — not approved) | Stale data must be labeled clearly; never fabricate numbers | Monitoring pipeline | Connector verification; approval of threshold | TBD — decision required |
| Embedding model | `TBD — decision required` | Gemini Embedding / open-source — must be approved | Vector store must be verified; dimensions must not be locked prematurely | Ingestion pipeline cost; index build | pgvector availability; model decision | TBD — decision required |
| pgvector availability | Verify from migrations / project — currently NOT FOUND in 31 migrations | Alternative vector store (e.g., external) | Must verify before any vector column; do not assume | Existing DB may need extension install | Migration verification; extension approval | TBD — unverified |
| Conversation schema | 05_SCHEMA.md proposed — requires review gate + duplication resolution (§4.5) | Defer / simplify | RLS mandatory; anonymous behavior must match V1 decision | Migration + index build | Schema review; duplication questions | PROPOSED — blocked on review |
| Tool logging (`ai_tool_logs`) | Optional / proposed — duplication with `ai_messages.tool_calls` unresolved | Skip / integrate with message table | Must not expose secrets; retention TBD; super-admin access only for direct read | Storage; retention policy | Duplication decision (§4.5) | TBD — decision required |
| ColPali runtime | `BLOCKED — must approve model / runtime / storage / indexing / cost` before any schema / endpoint | Defer / skip | Must not invent model; storage architecture must be approved; cost evaluated | Inference cost; storage | Model decision; infrastructure approval; storage architecture | BLOCKED |
| Anonymous conversation | Client/session state only; NO server-side rows in V1 (per 01_PRD.md / 08_RULES.md) | Persistent anonymous (not V1) | Privacy; no silent merge on login; must not store PII without consent | None — client-only | V1 decision already made (not TBD) | VERIFIED — V1 decision |

Distinction: recommendations (gateway mechanism, SSE, fallback chain, rate-limit design) can be proposed; approvals required (ColPali, embedding model, pgvector, schema review, duplication decisions, stock threshold) must not be silently approved.

# 13. Security review checklist (planned tests — not claims of current failure)

Use this checklist before any implementation review. These are planned verification cases, not assertions that the current app fails them.

## Authentication / authorization
- [ ] Unauthenticated access to private user data blocked (RLS + auth check)
- [ ] Authenticated donor cannot access another donor's information (`donor_profiles` RLS)
- [ ] Requester cannot access another requester's `requests` (RLS verified from fix_requester_donor_visibility.sql)
- [ ] Organizer cannot access another organizer's camps (camp owner / organizer rules verified)
- [ ] Role escalation attempts blocked (client never submits role; verified from Auth only)
- [ ] Super_admin does NOT automatically get unrestricted access to all private fields (explicit authorization required per operation)

## Tool / retrieval / prompt injection
- [ ] Malicious tool parameters rejected by gateway validation (type / range / allowed values)
- [ ] Prompt injection through retrieved documents blocked (retrieval = evidence, not instruction)
- [ ] Untrusted retrieved content never executed / never overrides authorization
- [ ] Stale stock results clearly labeled; never presented as current
- [ ] Stock never sourced from RAG (verified hard rule)

## Provider / streaming / failure
- [ ] Provider failure before first token → fallback triggered; no hang
- [ ] Provider failure after partial streaming → structured restart or graceful failure; NEVER concatenate partial + fallback
- [ ] Partial output not presented as complete answer after interruption
- [ ] Rate limit / quota exhaustion → graceful message; no hang; no raw error exposure
- [ ] All 3 providers configurable; failure of one does not kill chatbot
- [ ] No claim that any free tier guarantees unlimited / uninterrupted service

## Write / confirmation / secret
- [ ] Unauthorized write actions blocked (RLS + confirmation required)
- [ ] Write actions require explicit user confirmation (no silent execution)
- [ ] Provider secrets never in frontend / responses / logs (names only in docs)
- [ ] API-key exposure (if unresolved) reported as separate blocker — value never shown
- [ ] Service-role never used for ordinary user data access
- [ ] No `Co-Authored-By: Claude Code` trailer added to any commit

# 14. Strict boundaries (MANDATORY — design-only task)

- Created exactly one new file: `docs/ai-chatbot/09_GATEWAY_TECHNICAL_DESIGN.md`
- Did NOT modify the original eight documentation files (`01_PRD.md` through `08_RULES.md`).
- Did NOT modify application code (`src/`, `public/`, etc.).
- Did NOT create or apply migrations (no new `.sql` files; `supabase/migrations/` untouched — 31 files unchanged).
- Did NOT execute database writes (no SQL executed against DB).
- Did NOT deploy or call AI providers (no Gemini/Groq/OpenRouter calls).
- Did NOT inspect, print, or reproduce secret values (names referenced; no values shown; API-key exposure reported as blocker without revealing key).
- Did NOT modify `.env` or environment files.
- Did NOT run or modify the stock connector / pipeline (`blood_stock_import_staging`, mapping, promotion — untouched; design references verified path only).
- Did NOT install dependencies.
- Did NOT commit or push (`git status` unchanged for original files; only new file added).
- Did NOT silently resolve TBD decisions (all TBD/PROPOSED/BLOCKED marked explicitly; see §12 table).
- Did NOT add `Co-Authored-By: Claude Code` trailer.
- All 8 source docs remain unmodified; this design references them without altering them.

# 15. Conflicts between design and repository evidence (verified — none invented; all conflicts noted)

| Design claim | Repository evidence | Resolution / status |
|---|---|---|
| Gateway endpoint exists | None — only `send-pledge-certificate` edge function exists | PROPOSED — must be built |
| `ai_conversations` / `ai_messages` exist | None — no create DDL in 31 migrations | PROPOSED — blocked on schema review |
| `blood_requests` table | Actual table is `requests` (verified) | Design uses `requests`; corrected from earlier docs |
| `blood_banks` RLS policies | No RLS policies in migrations for `public.blood_banks` | Noted; must verify public access before relying on it |
| pgvector extension | Absent from all 31 migrations | Unverified — must verify before vector column |
| AI tool mapping audit | Phase 0 audit completed; mapping not finalized | TBD — decision required for each tool |
| ColPali runtime / model | Not decided; not in repo | BLOCKED — not invented |
| Provider secrets | Names planned; presence NOT independently verified | NOT YET VERIFIED — names only |
| Stock connector / pipeline | Verified existing; untouched by this design | Confirmed untouched |

# 16. Security assumptions still needing verification

- Provider secret presence (names only — never verified from repo evidence).
- API-key exposure in repository environment (separate blocker — value never shown; must be resolved before any gateway deployment).
- `public.blood_banks` read access (no RLS in migrations — must verify whether public or requires auth).
- `requests` RLS conditions for requester access (verify `fix_requester_donor_visibility.sql`).
- `blood_stock_import_staging` promotion / query interface (verify connector code before final tool contract).
- Supabase Edge Function SSE support (verify before choosing streaming protocol).
- pgvector extension availability (verify DB project / migrations before any vector design).
- Rate-limit infrastructure (verify available mechanisms before recommending design).

# 17. Completion report

1. File created: `docs/ai-chatbot/09_GATEWAY_TECHNICAL_DESIGN.md` (only new file).
2. Sections included: 1 (verification), 2 (architecture + diagrams), 3 (contract + JSON), 4 (auth/authz — mandatory), 5 (orchestrator + intent map), 6 (provider routing + streaming interruption), 7 (live tools — verified paths), 8 (RAG / ColPali boundaries), 9 (streaming / frontend), 10 (abuse / safety / observability), 11 (DB / threads — review 05_SCHEMA.md), 12 (decisions table), 13 (security checklist), 14 (boundaries), 15 (conflicts), 16 (unverified security assumptions), 17 (this report).
3. Recommendations vs unresolved approvals: gateway mechanism (recommended — PROPOSED), SSE (recommended — PROPOSED), fallback chain (recommended — PROPOSED), rate-limit design (recommended — PROPOSED); ColPali (BLOCKED — needs approval), embedding model (TBD — needs approval), pgvector (TBD — needs verification), schema review (PROPOSED — blocked on duplication resolution), stock freshness (TBD — needs approval), duplication questions (§4.5 — 4 open questions — needs decision).
4. Security assumptions unverified: provider secret presence, API-key exposure, `blood_banks` public access, `requests` RLS, stock connector interface, SSE support, pgvector, rate-limit mechanism.
5. Conflicts: none invented; all noted (§15). `requests` corrected; `blood_banks` RLS gap noted; colpali blocked; secrets unverified.
6. Confirmations: 8 source docs unmodified; no code edited; 31 migrations untouched; no DB writes; no deploy; no secrets exposed; no commit; no attribution trailer added; stock pipeline untouched.

# 18. Recommendation for next review step

Do NOT implement the gateway. Next step is approval review of this design (Section 14 boundaries + Section 12 decision table). Required approvals before any implementation:

1. Confirm gateway mechanism (Edge Function Deno vs separate service — §12).
2. Confirm streaming protocol compatibility with environment (§9 / §12).
3. Resolve 4 duplication questions in 05_SCHEMA.md Section 4.5 (§5 / §11).
4. Pass 05_SCHEMA.md Section 2 schema review gate (§11).
5. Verify provider secrets (names only — never values) and resolve API-key exposure blocker (§4.6 / §16).
6. Confirm ColPali remains BLOCKED until model / runtime / storage approved (§8.2).
7. Confirm stock freshness threshold (TBD — §7.2 / §12) and verify connector interface (§7.2 / §16).
8. Verify pgvector availability (or select alternative) (§8.1 / §12 / §16).
9. Verify `public.blood_banks` access / RLS (§4.5 / §16).

Only after these approvals — and with explicit user request — should implementation proceed. This design is only the specification; it is not authorization to build.
