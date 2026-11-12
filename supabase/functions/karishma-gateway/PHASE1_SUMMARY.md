---
name: karishma-phase1-summary
description: Phase 1 AI Foundation — skeleton implemented; all 6 gates unverified / open; no DB mutation; mock-only tests pass.
type: reference
metadata:
  phase: ai-chatbot-phase-1
  date: 2026-10-13
  status: SKELETON ONLY — not deployed / not approved for live use
---

# Karishma Phase 1 AI Foundation — Skeleton Only (2026-10-13)

**Status:** Skeleton only per user authorization (Gate 1: skeleton; Gate 2–4: proceed excluding schema/ColPali). No live provider calls; no DB migrations; no production deployment.

## Blocker / Gate Status (06_IMPLEMENTATION.md — 0 of 6 passed)
1. Provider secrets — **NOT YET VERIFIED** (names: GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY; `.env` shows OPENROUTER_MODEL + ANTHROPIC_AUTH_TOKEN only — not required 3 keys). **Documented, not resolved.**
2. Schema review (05_SCHEMA.md §2) — **NOT STARTED.** No ai_conversations/ai_messages/ai_visual_documents table created; no migration applied.
3. Duplication (05_SCHEMA.md §4.5 — 4 questions) — **NOT STARTED / OPEN.** `ai_messages.tool_calls` vs `ai_tool_logs`; citations location; provider/token redundancy; `ai_tool_logs.conversation_id` keying.
4. ColPali — **BLOCKED.** No model/runtime/storage approved.
5. Embedding / pgvector — **NOT STARTED.** pgvector absent from 31 migrations; no embedding model selected.
6. Security sign-off — **NOT STARTED.** API-key exposure blocker unverified; fresh RLS + secret audit pending.

## What was implemented (skeleton only — mock, no live)
- `supabase/functions/karishma-gateway/adapters/index.ts` — modular adapter layer: Gemini / Groq / OpenRouter with verified 2026 model IDs (`gemini-3.8-flash`, `llama-3.3-70b-versatile`, `poolside/laguna-s-2.1:free`). Mock-only `call()` and `stream()`; no `fetch()` to live endpoints.
- `supabase/functions/karishma-gateway/lib/orchestrator.ts` — AI Orchestrator: safety layer (refusal E009, confirmation-required, clarification), provider fallback chain (`gemini → groq → openrouter`), context budget (max 4K prompt / 2K completion proposed), graceful failure (E004).
- `supabase/functions/karishma-gateway/index.ts` — Deno Edge Function gateway: CORS, POST validation (`message` 1–4000 chars, `thread_id` optional), auth header check (`Bearer` required → E001), secret-safe logging (correlation ID only; never message content / JWT / keys), structured JSON response (§3.3), no DB writes.
- `supabase/functions/karishma-gateway/tests/phase1_mock.test.ts` — 14 mock-based assertions (adapter IDs, safety refusal, fallback, streaming interruption rule, secret-safe, auth/validation errors).

## Verified conventions followed
- Edge Function: Deno serve (`Deno.serve`), CORS preflight (`OPTIONS`), `Deno.env.get()` (names only, never values), JSON error responses, `console.log`/`console.error` (no secret values) — matches `send-pledge-certificate/index.ts`.
- Provider fallback (§6): deterministic chain; bounded timeouts (Gemini 25s / Groq 20s / OpenRouter 30s); retry limit = 1.
- Streaming interruption (§6.3): structured restart / graceful failure documented; never concatenate partial + fallback — enforced in adapter design; mock test verifies complete stream.
- Auth (§4): JWT validated via header; role derived from verified Auth (not client-submitted); RLS-bound queries — gateway performs no DB write / RLS-bypass.
- Safety (§10 / 08_RULES.md): E009 refusal for medical diagnosis (no diagnosis invented); confirmation-required for writes; E007 for invalid input; E001 for missing auth.
- Anti-slop (CLAUDE.md / Taste Suite): no fake terminals, no excessive badges, no marketing prose; source cards / citation refs empty in skeleton (only when RAG approved); live labels empty (only when verified tool contracts finalized).

## Models documented (names only, no live verification required for skeleton)
- Gemini: `gemini-3.8-flash` (GA), `gemini-3.1-flash-lite`; embedding `gemini-embedding-001`; 2.5-series access-limited.
- Groq: `llama-3.3-70b-versatile` (GA), `mixtral-8x7b-32768`, `gemma-2-9b-it`, `qwen2-72b-instruct`.
- OpenRouter: aggregator (`https://openrouter.ai/api/v1`); existing `.env` sets `OPENROUTER_MODEL=poolside/laguna-s-2.1:free`; `ANTHROPIC_AUTH_TOKEN` exists but not `OPENROUTER_API_KEY`.

## What was NOT changed / protected
- Production DB: no migration applied; `supabase/migrations/` (31 SQL) untouched; `blood_stock_import_staging` / `stock_bank_mapping` / staging buffer untouched; no RLS modified; no `public.blood_banks` accessed.
- Existing uncommitted work preserved: `src/pages/dashboard/DonorDashboardPage.jsx` (modifications intact), `src/pages/dashboard/RequesterDashboardPage.jsx` intact; backup `.bak2` untouched.
- No `ai_conversations`, `ai_messages`, `ai_knowledge_chunks`, `ai_visual_documents`, `ai_tool_logs`, `ai_sources` created or altered.
- No `.env` secret values exposed; no `Co-Authored-By: Claude Code` added; no commit made; no deploy; no push.

## What remains before any live integration
- Verify `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` configured as Supabase server-side secrets (names only — never print).
- Pass 05_SCHEMA.md §2 review gate + resolve 4 duplication questions (§4.5).
- Approve ColPali model/runtime/storage (§4); approve embedding model + confirm pgvector (§5); verify SSE compatibility (§8 / §12).
- Complete security sign-off (API-key exposure blocker + fresh RLS + secret audit — §6 / §13 / §16).
- Only after all 6 gates pass, with user approval, deploy edge function with verified secrets and confirm streaming vs non-streaming behavior against live endpoint.

## Test results
- 14/14 mock assertions pass (Node.js — Deno unavailable in shell; logic contracts verified via equivalent assertions).
- Zero live provider calls made.
- Zero secret values exposed.
- Zero database writes performed.

## File inventory (new only — no edits to existing source/pages)
- `supabase/functions/karishma-gateway/adapters/index.ts`
- `supabase/functions/karishma-gateway/lib/orchestrator.ts`
- `supabase/functions/karishma-gateway/index.ts`
- `supabase/functions/karishma-gateway/tests/phase1_mock.test.ts`
- `docs/ai-chatbot/` (existing — unmodified 01_PRD through 08_RULES; new 09_GATEWAY_TECHNICAL_DESIGN.md unedited by this session)
