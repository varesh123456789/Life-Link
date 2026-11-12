---
name: karishma-phase2-schema-decisions
description: Schema review decisions for Karishma Phase 2 — 4 duplication questions resolved (design review only; gates unchanged; no migration; no implementation).
type: reference
metadata:
  phase: ai-chatbot-phase-2-design
  date: 2026-10-13
  status: DESIGN REVIEW ONLY — approved decisions not yet implemented; no gate approval given
  authority: Pending user approval of presented decisions; no migration until Gate 2 passes and Gate 3 resolved with these decisions
---

# Karishma Schema Review — Phase 2 Design Decisions (2026-10-13)

Status: **DESIGN APPROVED (2026-10-13). Q1–Q4 approved as selected; 6 cross-cutting items approved (design only). No migration created. No tables altered. All six gates preserved (NOT cleared). Phase 2 NOT started.** See "User-approved decisions" section below for recorded approvals.

## Source verification (read-only — no edits to 01-08)
- Read `05_SCHEMA.md` §2 (mandatory review gate), §3.1-3.6 (proposed tables), §4.1-4.5 (duplication review, 4 open questions).
- Cross-checked `09_GATEWAY_TECHNICAL_DESIGN.md` §5 (orchestrator), §11 (DB/thread boundaries), §12 (decisions table — all schema-related entries marked TBD/PROPOSED).
- Confirmed: all 6 gates 0/6 per 06_IMPLEMENTATION.md; ColPali BLOCKED (§4 / §8.2); pgvector unverified (§8.1 / 12); no `ai_*` table exists (verified: 31 migrations, none create AI tables; `supabase/functions/` has only `send-pledge-certificate`).
- Existing uncommitted work (DonorDashboardPage.jsx / RequesterDashboardPage.jsx) preserved; no commit/push/deploy.

## Approvals required for implementation (explicit — not assumed)
Before any SQL migration for Phase 2 (conversation storage / message storage / RAG / ColPali):
- [ ] **Gate 2** (05_SCHEMA.md §2): pass full review (ownership, anonymous behavior V1, message storage, citations, tool-call metadata, provider/token metadata, retention, privacy, RLS, indexing, pgvector, embedding dimensions, ColPali storage).
- [x] **Gate 3** (05_SCHEMA.md §4.5): resolve 4 duplication questions (resolved for MVP; citations stored with response/message).
- [x] **Gate 4** (ColPali): **DEFERRED / OUT OF MVP** per official scope decision. Do not implement, install, or depend on ColPali.
- [x] **Gate 5** (embedding / pgvector): **RESOLVED FOR MVP** — `gemini-embedding-001` (768 dimensions), `pgvector`, `ai_sources`, and `ai_knowledge_chunks`.
- [ ] **Gate 6** (security): fresh RLS audit + API-key exposure blocker resolution (§13 / 16 / 4.6).

No approval was granted by this review. Decisions below are recommendations only.

---

## Decision 1 — `ai_messages.tool_calls` vs `ai_tool_logs` (§4.1 / §4.5 Q1)

**Decision: Keep both — `tool_calls` on message (UI/render context) + `ai_tool_logs` (audit/observability).**

**Rationale:**
- `ai_messages.tool_calls` (jsonb, nullable) serves message-level UI: which tool was executed for this assistant turn, arguments summary, result status — needed for citation cards and tool-output display (§7 live-tool contracts, §4.1).
- `ai_tool_logs` (separate table, §3.6 / 4.4) serves audit/observability: execution timing, provider, failure rate, fallback events — needed for Phase 1 monitoring (§6 failure tracking) and Phase 7 hardening (§10.3 / 7).
- Removing either loses a clearly distinct use-case; combining them into one structure would either bloat message rows (audit fields not needed per render) or require expensive joins for audit queries.

**Trade-offs:**
- Pro: preserves both display and audit paths; compatible with future Life-Link tool contracts (§7.1-7.8, verified table paths only); allows message-level retrieval of tool results for citation assembly (§5.3 / 8.1).
- Con: slight duplication of tool-name/status fields; requires maintenance of both on write (gateway must write both or derive one from other). Mitigation: gateway writes `tool_calls` to message; security-definer writes `ai_tool_logs`; messages reference logs by message_id if needed.

**Compatibility:**
- RAG (Phase 3): message-level citations reference verified retrieval (§8.1 / 11); tool-call metadata doesn't affect retrieval.
- Live Life-Link tools (Phase 5): tool contracts (§7) use verified tables (`requests`, `blood_camps`, `blood_stock_import_staging`); `ai_tool_logs` tracks execution against those verified paths without altering them.
- ColPali (Phase 4 BLOCKED): `ai_visual_documents` (§3.5) is separate; no overlap with tool logging.

**Design recommendation (not implemented):**
- `ai_messages.tool_calls`: `{ tool_name, args_summary, result_summary, status, execution_time_ms? }` (minimal — display only).
- `ai_tool_logs`: full audit (with `message_id`, `conversation_id`, `provider`, `execution_time_ms`, `error_message`, `status`, `created_at`, 30-day retention TBD).
- Both maintained; duplication acknowledged and accepted for V1 (§4.1 note explicitly calls this out as unresolved — resolving here with both kept).

---

## Decision 2 — Citations storage (§4.2 / §4.5 Q2)

**Decision: Keep `ai_messages.citations` (jsonb per message) + `ai_sources` registry + `ai_knowledge_chunks` retrieval store; never invent citations.**

**Rationale:**
- `ai_messages.citations` (jsonb, nullable) holds per-message source references for immediate UI rendering (source card per message, §4.2 / 4 / 08_RULES.md rule 11 / 01_PRD.md §12 / §4.2 "citations must never be invented"). Must reference verified retrieval (from `ai_knowledge_chunks` via `source_id`) — never fabricate when retrieval returns nothing (§8.1 / 3.1 / 10.5 / 11). 
- `ai_sources` (§3.3) is the authoritative registry (title, source_type, authority, url, version) — read-only for public/auth, write by super_admin (§3.3 RLS). Citations point here (by `source_id`), never invent new source records.
- `ai_knowledge_chunks` (§3.4) is the verified retrieval store (`chunk_text` + `embedding` + `source_id`); retrieval returns chunks with verified `source_id`; citation references that `source_id`; citation never includes invented chunk/page.
- Separate citation-join table over-engineered for V1: message-level citation arrays are sufficient for rendering (each message typically has 0-3 sources); joining a separate table per message adds complexity without benefit when chunks are already indexed by `source_id`.

**Trade-offs:**
- Pro: message-level citation keeps UI rendering simple; authoritative source registry prevents invention; retrieval-backed citations satisfy 08_RULES.md rule 11 (no fabricated citations) and §10.5.
- Con: denormalized (citation repeats `source_id`/`title` per message rather than pure foreign-key reference). Mitigation: citation only stores `source_id`, `chunk_ref`, `authority` — not full chunk text; full source data fetched from `ai_sources` on render.

**Compatibility:**
- Future RAG (Phase 3): retrieval endpoint (§8.1 / 9.2) returns chunks + `source_id`; message citations reference those IDs; citation integrity can be verified by comparing message citation refs against retrieval results (§8.1 / 13 / 10.5).
- ColPali (BLOCKED): `ai_visual_documents` (§3.5) references `ai_sources`; visual citations would use same `source_id` + document/page reference — schema compatible but not implemented until decision.
- Live-data labels (§3.3 / 7): separate from citations ("Live Life-Link data" vs "Authoritative source"); citations don't include live-data; live labels built from verified DB query results (§7.2 / 3.5 / 9.4).

**Design recommendation:**
- Keep `ai_messages.citations` as `jsonb` array of `{ source_id, chunk_ref?, authority, retrieved: boolean }`; `source_id` must reference existing `ai_sources` row (enforced at gateway write, not DB FK — avoids migration dependency on RAG ingestion order); `chunk_ref` nullable; `retrieved` boolean required (true = backed by verified retrieval, false = not retrieved or source unavailable — prevents invention when no result).
- Do NOT denormalize full chunk text or source title into citation; fetch from `ai_sources` at render.

---

## Decision 3 — Provider / token metadata redundancy (§4.3 / §4.5 Q3)

**Decision: Keep both — per-message (`provider_used`, `tokens_used`) + audit (`ai_tool_logs.provider`, `execution_time_ms`).**

**Rationale:**
- `ai_messages.provider_used` + `tokens_used` (§3.2 / 4.3) serve message-level budgeting, display, and user context (which provider served this response; token consumption for this turn). Needed for per-conversation budget enforcement (§5.2 context budget / §6.5) and for showing provider in message metadata (§3.3 response schema / §9 / 4.1).
- `ai_tool_logs.provider` + `execution_time_ms` (§3.6 / 4.4) serve audit/observability: provider failure tracking (§6.2 / 6.3 / §10 / 13), fallback event logging, rate-limit monitoring (§10.2 / 10.3). Required for Phase 1 provider-switch verification (§6 / 11 acceptance criteria: "fallback triggers on failure"), Phase 7 hardening (§7 / 10.4 / 13), and security audit (§13 / 16).
- Removing either loses clearly distinct information need. The duplication is only of the provider name and execution time, not of message semantics.

**Trade-offs:**
- Pro: message-level fields support UI/budget; audit-level fields support failure monitoring; both are read by different consumers (frontend vs admin / security audit). Consistent with Phase 1 design (§6) where provider router tracks failure per attempt.
- Con: write must set both (gateway writes message fields; security definer writes audit fields). Mitigation: gateway writes message fields directly; audit fields written by separate mechanism (security-definer function or gateway after response — only names, never secret values or message content per §10.6).

**Compatibility:**
- Phase 1 gateway (§3.3 / §6 / 9): response includes `provider_used`; message storage uses that; audit table records same for failure tracking.
- Phase 7 (§7 / 10.7 / 13): audit of provider failure rates requires `ai_tool_logs`; message-level fields not sufficient.
- No conflict with RAG / ColPali / live tools — provider metadata is independent of retrieval/tool execution.

**Design recommendation:**
- `ai_messages`: `provider_used` (text, nullable — 'gemini'/'groq'/'openrouter'/'fallback'), `tokens_used` (int, nullable — prompt + completion per turn).
- `ai_tool_logs`: `provider` (text, not null for tool execution records), `execution_time_ms` (int, nullable — timing for audit), `status` (check: 'success'/'failure'/'fallback'/'timeout'), `conversation_id` (nullable — Decision 4), `message_id` (nullable — can reference message if tool executed in response to message).
- Keep both; duplication acknowledged and accepted (§4.3 / §4.5 explicitly unresolved — resolving here).

---

## Decision 4 — `ai_tool_logs` conversation back-reference (§4.4 / §4.5 Q4)

**Decision: Keep `conversation_id` (nullable, references `ai_conversations` on delete cascade) + optionally `message_id`.**

**Rationale:**
- `conversation_id` enables conversation-level audit queries (§3.6 / 10.7 / 6 / 11): "how many tool failures in this thread?"; "provider fallback rate per conversation"; security audit per-user (§13 / 16). Without it, audit requires joining through `message_id` → `ai_messages` → `ai_conversations`, which is more complex and potentially fails when message is deleted (but `conversation_id` persists).
- `message_id` (optional, nullable) is useful for linking a tool execution to the message that triggered it (e.g., tool call generated in response to user message at turn N). Can be added later if needed; not required for V1.
- Making `conversation_id` nullable (not NOT NULL) allows audit of anonymous / pre-thread tool calls (if any) and tool executions where conversation isn't yet persistent (V1 anonymous: no server-side conversation for anonymous sessions per §2 / 08_RULES.md rule 30 / 01_PRD.md §4).

**Trade-offs:**
- Pro: conversation-level analytics straightforward; RLS applies via parent `ai_conversations` ownership (§3.1 / 3.6); supports 30-day retention purge on conversation scope (§3.6).
- Con: requires `ai_conversations` to exist (Phase 2 dependency). Since Phase 2 creates `ai_conversations` first, this is acceptable sequencing. Nullability avoids requiring conversation before audit record.
- If `message_id` added later: minimal impact (new nullable column); no migration breaking change.

**Compatibility:**
- RLS (§3.6): `ai_tool_logs` super_admin only for direct access; system writes via security definer; `conversation_id` doesn't expose private data because audit only shows aggregated/structured data (no message content, no secret values, no JWT — per §10.6).
- Anonymous V1 (§2 / 03_APP_FLOW.md / 08_RULES.md rule 30): anonymous sessions have no `ai_conversations`; `conversation_id` nullable allows audit of any permitted tool executions without forcing server-side conversation storage.
- Phase 5 live tools (§7.1-7.8): tool calls use verified DB paths (`blood_banks`, `requests`, etc.); audit tracks execution against verified paths; no dependency on conversation storage for tool functionality.

**Design recommendation:**
- `conversation_id` (uuid, nullable, references `ai_conversations(id)` on delete cascade, index on `conversation_id`).
- `message_id` (uuid, nullable, references `ai_messages(id)` on delete set null, optional — can be added when Phase 2 messages are implemented).
- Both nullable; RLS via security-definer writes only; no direct user access to audit table (§3.6 / 10.6 / 13 / 4.6).

---

## Cross-cutting verification (authorization / ownership / RLS / retention / privacy / indexing / pgvector)

Per §2 (mandatory review gate — NOT PASSED; recommendations only):

| Requirement (§2) | How addressed in these decisions | Status |
|---|---|---|
| Conversation ownership | `ai_conversations.user_id` = `auth.uid()`; `ai_messages` access via parent ownership (§3.1 / 3.2) | Design ready; needs implementation gate |
| Anonymous V1 behavior | No server-side `ai_conversations` rows for anonymous (§2 / 08_RULES.md 30 / §5.2) | Confirmed; decisions compatible |
| Message storage | `ai_messages` with `conversation_id` FK; RLS via parent (§3.2) | Design ready |
| Citations | `ai_messages.citations` jsonb; backed by `ai_sources` + `ai_knowledge_chunks`; never invented (§3.3 / 3.4 / 4.2) | Decision 2 resolves |
| Tool-call metadata | `tool_calls` on message + `ai_tool_logs` audit (Decision 1) | Decision 1 resolves |
| Provider metadata | Both per-message (`provider_used`, `tokens_used`) and audit (Decision 3) | Decision 3 resolves |
| Token metadata | `tokens_used` on message + execution timing in audit | Design ready |
| Retention | `ai_tool_logs` 30-day purge (TBD — needs approval; §3.6) | Unresolved — needs Gate 6 / §12 |
| Privacy | No PII in citations/tool logs; RLS enforced; audit via security definer (§3.6 / 10.6 / 4.6) | Design ready |
| RLS | All proposed tables have RLS defined (§3.1-3.6) | Design ready; verify at implementation |
| Indexing | `idx_ai_conversations_user_id`, `idx_ai_messages_conversation_id`, `idx_ai_tool_logs_conversation_id` proposed (§3.1-3.6) | Design ready |
| pgvector | Extension enabled in Supabase migration | RESOLVED FOR MVP |
| Embedding dimensions | `gemini-embedding-001` (768 dimensions) | RESOLVED FOR MVP |
| ColPali storage | DEFERRED / OUT OF MVP; do not implement | DEFERRED |

---

## Unresolved / still requiring approval (explicit — not silently resolved)

| Item | Status | What approval is needed |
|---|---|---|
| Gate 2 (schema review §2) | APPROVED FOR MVP | RAG tables `ai_sources` and `ai_knowledge_chunks` approved |
| Gate 3 (duplication §4.5) | RESOLVED FOR MVP | Citations embedded directly in gateway response |
| Gate 4 (ColPali) | DEFERRED / OUT OF MVP | Officially out of MVP scope; do not implement |
| Gate 5 (embedding / pgvector) | RESOLVED FOR MVP | `gemini-embedding-001`, 768 dimensions, `pgvector`, `ai_sources`, `ai_knowledge_chunks` |
| Gate 6 (security) | ACTIVE | RLS fresh audit + secret-exposure audit |
| Retention period (`ai_tool_logs` 30-day) | TBD (§3.6 / 10.7 / 12) | Data retention policy approval |
| Vector dimensions / index type | RESOLVED FOR MVP | 768 dimensions / Cosine distance index |
| `message_id` optional on `ai_tool_logs` | Optional / not required | Can be deferred to Phase 3/5 when message storage is active |

---

## What was NOT done (strict restrictions respected)
- No `.sql` migration created or applied.
- No existing document (`01_PRD.md`–`08_RULES.md`) modified.
- No `supabase/migrations/` file edited.
- No `ai_conversations`, `ai_messages`, `ai_sources`, `ai_knowledge_chunks`, `ai_visual_documents`, `ai_tool_logs` created.
- No RLS modified, no `public.blood_banks` touched, no stock pipeline changed.
- No Phase 2 code implemented (no conversation sidebar, no message storage endpoint, no RAG retrieval endpoint, no ColPali endpoint).
- No live AI provider contacted; no secret values shown or configured.
- No `Co-Authored-By: Claude Code` added; no commit; no push; no deploy.
- Uncommitted `DonorDashboardPage.jsx` / `RequesterDashboardPage.jsx` preserved.
- All 6 approval gates unchanged.

---

## For user approval (presented for review — not pre-approved)

The four duplication questions (§4.5) have been analyzed with design recommendations. All four recommendations align with verified repository conventions (`send-pledge-certificate` patterns, existing RLS, existing auth, existing table paths for life-link tools, anti-slop design rules, anonymous V1 decision). Before any Phase 2 migration is written:

1. Confirm Q1: keep both `tool_calls` (message) + `ai_tool_logs` (audit) — **selected**
2. Confirm Q2: keep `messages.citations` (jsonb) + `ai_sources` + chunks — **selected**
3. Confirm Q3: keep both `provider_used`/`tokens_used` (message) + `provider`/`execution_time_ms` (audit) — **selected**
4. Confirm Q4: keep `conversation_id` (nullable, with optional `message_id`) — **selected**

If any of these 4 should differ, state which and why; otherwise, with all 6 gates still open, these decisions become the design input for when Gates 2-5 complete.

**No implementation follows until: (a) all 6 gates pass, (b) user explicitly approves these 4 design choices, (c) ColPali decision made (Gate 4), (d) embedding/pvector decision made (Gate 5), (e) security sign-off (Gate 6).**

---

## User-approved decisions — recorded 2026-10-13 (read-only source docs untouched; design-only document update; no Phase 2 started)

Status: APPROVALS RECORDED — NOT IMPLEMENTED. All 6 gates preserved (not cleared). No .sql / RLS / table / stock / deploy change.

### Duplication (Q1–Q4) — APPROVED AS SELECTED
- Q1 (§4.1): keep both `ai_messages.tool_calls` (message) + `ai_tool_logs` (audit) — approved.
- Q2 (§4.2): keep `messages.citations` (jsonb) + `ai_sources` + chunks; never invent; `retrieved` required — approved.
- Q3 (§4.3): keep both `provider_used`/`tokens_used` + audit `provider`/`execution_time_ms` — approved.
- Q4 (§4.4): keep `conversation_id` (nullable, cascade) + optional `message_id` (nullable, deferred) — approved.

### Cross-cutting Gate 2 — APPROVED (design only; no RLS applied yet)
1. Ownership / authorization: user-owned (`auth.uid()`); parent RLS — approved.
2. Anonymous V1: client-only; no server `ai_conversations` — approved.
3. RLS / cross-user: security-definer audit; parent ownership messages — approved.
4. Citations: retrieval-backed only; `retrieved: false` when unavailable — approved.
5. Retention / privacy: proposed 30d audit / 90d messages; subject to final policy review — approved as proposed; final value still requires policy sign-off.
6. RAG / live-tool sequencing: `ai_knowledge_chunks` + `ai_sources`; audit via verified DB paths; message storage before linkage — approved.

### Gate decisions — preserved (not cleared)
- Gate 1 (secrets): NOT VERIFIED — names only; `.env` lacks OPENROUTER_API_KEY; not configured.
- Gate 2 (schema): design approved above; NO migration / RLS applied; `05_SCHEMA.md` unedited.
- Gate 3 (duplication): 4 decisions approved; NOT applied to SQL.
- Gate 4 (ColPali): BLOCKED — stays blocked (`ai_visual_documents` proposed only).
- Gate 5 (embedding / pgvector): NOT STARTED — compare models; DO NOT LOCK DIMENSIONS; `gemini-embedding-001` noted; alternatives open.
- Gate 6 (security): NOT STARTED — fresh RLS audit + API-key blocker + retention finalization required.

### Unresolved (explicit — not silently resolved)
- Retention period: 30d / 90d proposed; needs final policy review (your approval recorded; final value pending).
- Vector dimensions / embedding model: open comparison; dimensions NOT locked (Gate 5).
- ColPali runtime / storage: BLOCKED (Gate 4).
- Provider secret verification: unverified (Gate 1).
- Security sign-off: required (Gate 6).

### Restrictions respected (verified)
- No `.sql` migration; `supabase/migrations/` untouched (31 files).
- `05_SCHEMA.md` / 01–08 unedited (`git diff` = 0 on protected source docs).
- No `ai_*` table created / altered; no RLS changed; `public.blood_banks` untouched; `blood_stock_import_staging` / mapping untouched.
- Phase 2 NOT STARTED; no message/RAG/ColPali endpoint implemented.
- No live provider call; no secret value shown / configured; no `.env` edit.
- Uncommitted dashboard files preserved (no content edit by this session).
- No `Co-Authored-By` / commit / push / deploy.
- Taste Skill anti-slop preserved.
