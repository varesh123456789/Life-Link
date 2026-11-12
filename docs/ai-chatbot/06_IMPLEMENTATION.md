---
name: ai-chatbot-implementation
description: Life-Link AI Chatbot — Implementation Plan (Phased — Not Executed)
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Implementation Plan (Phased, Not Executed)
Version: 0.1
Status: DRAFT / PLANNING ONLY — nothing implemented
Last Updated: 2026-10-10
Authority: Planning — do NOT implement until approved; must not modify production stock pipeline
Dependencies: 01_PRD.md, 02_TECH_STACK.md, 05_SCHEMA.md, 08_RULES.md

IMPORTANT: Each phase lists files/components LIKELY INVOLVED. Nothing is implemented.
Nothing below changes production stock connector / pipeline.

# Phase 0 — Repository / Database Audit
- Status: **COMPLETED (read-only audit + review + verification)** — see 07_TRACKER.md for verified findings.
- Objective: full inventory of existing tables, RLS, edge functions, auth, secrets. FOR EACH PROPOSED AI TOOL (blood-bank search / stock lookup / camp search / request status / donor context / requester context / organizer context): identify actual existing table(s), RPC(s), Edge Functions, query path, or frontend data path; identify RLS/authorization boundary; identify read/write; identify required parameters; identify returned fields; identify sensitive fields that must NOT enter AI context; determine whether existing backend function can be reused; do NOT create duplicate functionality if safe existing path exists. Deliver tool-mapping audit document per tool (Purpose / Existing implementation / Tables / RPC/Function / Authorization / Allowed roles / Read/Write / Sensitive fields / AI exposure / Status or "TBD — implementation required").
- Files / Components: all supabase/migrations/*.sql; src/lib/supabaseClient.js; src/context/AuthContext.jsx; supabase/functions/.
- Dependencies: access to production DB (read-only audit first).
- Acceptance Criteria: complete table inventory; RLS policies documented; secret names verified (names only — never values); tool-mapping audit delivered for all proposed AI tools; proposed AI schema reviewed and approved (05_SCHEMA.md gate) before any migration; anonymous behavior defined (no permanent anonymous server-side storage in V1); no unauthorized changes.
- Tests: audit script verifies no missing RLS; no secret exposure.
- Security: audit only; no write to production DB.
- Must NOT change: any production table; any stock pipeline; any RLS.

## Phase 0 — Next-Step Gate (6 steps, sequential — do not skip)
Before any AI implementation work begins, these six gates must be passed in order. Each gate is a **decision point, not a formality**. If a gate cannot be passed, work stops and the blocker is reported — do not silently resolve it.

1. **Provider-secret verification.** Confirm GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY exist as Supabase server-side secrets (names only — never values). If any secret is missing, configuration must happen before gateway deployment. **Current status: NOT YET VERIFIED.**
2. **Schema review gate.** Pass the schema review defined in 05_SCHEMA.md Section 2 before writing any migration. This includes: conversation ownership; anonymous behavior; message storage; citations; tool-call metadata; provider metadata; token metadata; retention; privacy; RLS; indexing; pgvector availability; embedding dimensions; ColPali storage requirements. **Current status: NOT STARTED.**
3. **Duplication decision.** Resolve the four open duplication questions in 05_SCHEMA.md Section 4.5 (ai_messages.tool_calls vs ai_tool_logs; citations location; provider/token metadata redundancy; ai_tool_logs conversation_id keying). **Current status: RESOLVED FOR MVP (citations embedded directly in response).**
4. **ColPali runtime approval.** **Current status: DEFERRED / OUT OF MVP.** ColPali is officially out of scope for the MVP. Do not install, configure, or depend on ColPali.
5. **Embedding / vector decision.** **Current status: RESOLVED FOR MVP.** Approved model is `gemini-embedding-001` with 768 dimensions using Supabase `pgvector`, `ai_sources`, and `ai_knowledge_chunks`.
6. **Security sign-off.** Complete the security follow-up for the API-key exposure identified during Phase 0 review, plus a fresh RLS + secret-exposure audit. No production deployment without sign-off. **Current status: ACTIVE.**

# Phase 1 — AI Foundation
- Objective: provider abstraction + AI Orchestrator + gateway + streaming infra. Orchestrator routes intent/capability, manages context/token budgeting, selects retrieval/tool/evidence, applies safety checks, selects provider/fallback. Authorization remains Supabase Auth + RLS (orchestrator does NOT decide access).
- Files / Components: `supabase/functions/karishma-gateway/` (Deno Edge Function), `AIOrchestrator`, `GeminiAdapter`.
- Status: DEPLOYED (Version 27 with authenticated JWT verification).

# Phase 2 — Conversations / Threads
- Objective: persistent thread storage + resume + auto-title.
- Files / Components likely involved: new migrations (05_SCHEMA.md — ai_conversations, ai_messages); new API endpoints / Edge Functions; frontend thread sidebar component.
- Status: UI presentation active; database persistence pending Phase 2 migration.

# Phase 3 — Text RAG (Active MVP Architecture)
- Objective: text retrieval + citations + deterministic ingestion pipeline.
- Model: `gemini-embedding-001` (768 dimensions).
- Storage: Supabase `pgvector` with `ai_sources` and `ai_knowledge_chunks` (`embedding vector(768)`).
- Corpus: `docs/LifeLink_Project_Knowledge_Dossier.md` chunked deterministically with markdown section metadata.
- Retrieval: `match_ai_knowledge_chunks` RPC with cosine distance and relevance threshold filtering.
- Generation: Grounded Gemini answer generation citing source document/section tags.
- Status: IMPLEMENTING FOR MVP.

# Phase 4 — ColPali / Visual Retrieval (DEFERRED / OUT OF MVP)
> [!NOTE]
> **DEFERRED / OUT OF MVP**: ColPali is officially OUT of MVP scope. Do not implement, install, configure, deploy, or depend on ColPali. Historical requirements are retained for post-MVP evaluation.
- Status: DEFERRED / OUT OF MVP.
- Objective (Future): visual document retrieval for complex PDFs, tables, charts, forms where visual layout contributes meaning.

# Phase 5 — Life-Link Tools
- Objective: live database access via verified tools (blood-bank, stock, camps, requests, donor/requester context).
- Files / Components likely involved: new tool-calling module; verified Supabase RPC / table queries; role-aware access layer.
- Dependencies: Phase 0 (verified existing APIs); Phase 1 (gateway); Phase 2 (thread context for tool results).
- Acceptance Criteria: tool returns verified data; clearly labeled as live; role access enforced (RLS); never fabricate; never use RAG as source of truth for current stock.
- Tests: each tool call returns correct data for role; unauthorized access blocked; failure handled gracefully.
- Security: RLS never bypassed; LLM never trusted for auth.
- Must NOT change: existing stock pipeline / connector; existing tables; existing RLS policies.

# Phase 6 — Personalization
- Objective: role-aware context + personalization (without inventing permissions).
- Files / Components likely involved: context builder (reads Auth session); thread context enrichment; preference storage (optional / TBD).
- Dependencies: Phase 2; Phase 5.
- Acceptance Criteria: context includes correct role info; never exposes unauthorized data; personalization improves over time (where permitted).
- Tests: role A sees only permitted info; unauthorized access blocked.
- Security: authorization remains database-based.
- Must NOT invent: permissions not supported by existing RLS.

# Phase 7 — Safety / Fallback Hardening
- Objective: medical-safety controls + provider fallback + emergency guidance + write confirmation + safe outcome enforcement (every request ends in valid answer / deterministic result / clarification / safe refusal / graceful failure; never hang, fabricate, or expose raw errors; distinguish provider / retrieval / tool / application failure).
- Files / Components likely involved: safety filter / rules engine; emergency response handler; confirmation UI; fallback monitoring.
- Dependencies: Phase 1; Phase 5.
- Acceptance Criteria: dangerous medical queries receive bounded safe response (not diagnosis); emergency recommendations include real-world referral; all destructive actions require confirmation; provider failure triggers fallback.
- Tests: emergency query -> bounded response; write action -> confirmation required; provider failure -> fallback.
- Security: no silent destructive actions; no diagnosis; no secret exposure.
- Must NOT implement: unverified medical advice; automatic destructive actions.

# Phase 8 — Testing / Evaluation
- Objective: comprehensive testing, security audit, quality evaluation.
- Files / Components likely involved: test suites (integration / security); evaluation framework (future / proposed); audit scripts.
- Dependencies: Phase 7 complete; production-like environment.
- Acceptance Criteria: all phases pass security audit; RLS verified; fallback verified; citation integrity verified; no fabricated data; documentation accurate.
- Tests: full integration; rate-limit simulation; failure injection; RLS audit.
- Security: final audit must pass before production.
- Must NOT deploy to production without audit.

# Phase 9 — Production Readiness
- Objective: deploy; observe; iterate.
- Files / Components likely involved: deployment scripts; observability dashboards; feedback loop.
- Dependencies: Phase 8; approved deployment plan.
- Acceptance Criteria: service available; provider fallback working; monitoring active; documentation updated to reflect implemented state (not invented).
- Tests: production smoke tests; failure monitoring.
- Security: secrets verified (not in code); RLS active; audit completed.
- Must NOT claim: features implemented without verification; never modify documentation to invent unimplemented features.
