---
name: ai-chatbot-tech-stack
description: Life-Link AI Chatbot Technical Stack — verified + TBD decisions
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Technical Stack (V1 Planning)
Version: 0.1
Status: DRAFT / NOT IMPLEMENTED
Last Updated: 2026-10-09
Authority: Planning — no implementation
Dependencies: 01_PRD.md, 08_RULES.md

# 1. Existing Life-Link Stack (Verified from repo — CURRENT)
- Frontend: React 18, Vite, Tailwind CSS (confirmed by package.json / src/ structure).
- Backend / DB: Supabase (PostgreSQL + Auth + Realtime + Storage) — verified via src/lib/supabaseClient.js.
- Auth: Supabase Auth (email/password) — verified src/context/AuthContext.jsx + ProtectedRoute.jsx.
- Migrations: supabase/migrations/ (31 SQL files — verified).
- Edge Functions: supabase/functions/send-pledge-certificate (Deno/TypeScript) — verified.
- Routes (src/App.jsx): /, /login, /register, /pledge, /pledge/certificate, /camps, /dashboard/donor, /dashboard/requester, /dashboard/organizer, /dashboard/admin.
- Data: blood bank directory in data/; seed scripts in scripts/.
- Role model: donor / requester / organizer / super_admin — verified from dashboard pages and RLS files.

# 2. AI Architecture (V1 — Planned, Not Built)
- Provider abstraction layer (provider-agnostic): required. Do NOT bind entire application to Gemini.
- Streaming: planned via provider streaming endpoints; actual implementation TBD.
- Authentication / context: existing Supabase Auth session — verified; AI reads verified session, never trusts LLM for auth.
- RLS: existing Supabase RLS policies remain authoritative — verified from migrations.
- Secrets: GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY planned as Supabase server-side secrets — **NOT YET VERIFIED** from repository evidence. Configuration is required before gateway deployment. Never exposed to frontend.

# 3. Provider Abstraction (PLANNED — NOT YET VERIFIED / NOT IMPLEMENTED IN APP)
- Primary: Gemini (GEMINI_API_KEY — planned Supabase secret, NOT YET VERIFIED)
- Fallback 1: Groq (GROQ_API_KEY — planned Supabase secret, NOT YET VERIFIED)
- Fallback 2: OpenRouter (OPENROUTER_API_KEY — planned Supabase secret, NOT YET VERIFIED)
- Failure modes handled: rate limits, temporary failures, timeouts, outages, network failures.
- Requirement: failure from one provider must NOT kill the entire chatbot.
- No hard-coded provider selection; abstraction layer required.

# 4. Retrieval & Embeddings
## 4.1 Text RAG (Active MVP Architecture)
- Embeddings Model: `gemini-embedding-001` (primary provider).
- Embedding Dimension: 768 dimensions.
- Vector store: Supabase `pgvector` extension with cosine distance index (`vector_cosine_ops`).
- Tables: `ai_sources` (source document manifest) and `ai_knowledge_chunks` (`embedding vector(768)`).
- Ingestion: Deterministic chunking (~300–600 tokens) with markdown header metadata from `docs/LifeLink_Project_Knowledge_Dossier.md`.
- Retrieval: Vector similarity search via `match_ai_knowledge_chunks` RPC with relevance threshold and top-k filtering.
- Generation & Citations: Grounded Gemini answer generation citing source document/section tags.

## 4.2 ColPali / Visual Retrieval (DEFERRED / OUT OF MVP)
> [!NOTE]
> **DEFERRED / OUT OF MVP**: ColPali is officially OUT of MVP scope. Do not implement, install, configure, deploy, or depend on ColPali for Karishma MVP. Historical requirements are retained for post-MVP evaluation.

- Status: DEFERRED / OUT OF MVP.
- Use cases (Future): complex PDFs, tables, charts, forms, diagrams, scanned docs where visual layout contributes meaning.
- Must identify relevant document/page where practical; must not invent citations.

# 5. Conversations / Threads (Planned — Not Implemented)
- Storage: proposed new tables (see 05_SCHEMA.md); not existing.
- Auto-creation: first message starts a thread.
- Auto-titling: heuristic-based (e.g., extract topic from first turn / tool usage).
- Resumable: thread ID persisted; context budgeted (not full history).
- Searchable: planned eventually; not V1 required.

# 6. Live Life-Link Tools (Verified — Must Use Existing)
- Source data: existing Supabase tables (blood banks, stock, camps, requests, donor/requester profiles — verified schemas in migrations).
- Tools: must call verified existing RPC or table queries; never fabricate data.
- Access: through verified RLS; never bypass.
- Never use RAG as source of truth for current blood stock.

# 7. Streaming & Response
- AI Orchestrator (explicit architectural layer): routes intent/capability; manages conversation context and token budgeting; selects retrieval (Text RAG / ColPali / Life-Link Tools); merges evidence; applies safety checks; selects provider / fallback chain. Does NOT determine authorization — authorization remains Supabase Auth + RLS + backend enforcement.
- Architecture flow: USER → CHAT UI → AI ORCHESTRATOR → [retrieval / tool / evidence] → Safety Layer → Provider Router (Gemini → Groq → OpenRouter) → Response
- Streaming: planned via provider streaming endpoints.
- Source cards / citations: rendered in frontend; design spec in 04_DESIGN_SPEC.md (future UI/UX source of truth).
- Deterministic responses: where LLM unnecessary (e.g., stock lookup result formatted directly) — use existing data presentation.

# 8. Authentication & Authorization
- Existing: Supabase Auth (verified).
- AI context: reads verified Auth session (user id, role, profile where permitted).
- Never trust LLM for authorization.
- RLS enforced by database.

# 9. Security / Secrets
- Secrets planned for Supabase storage (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY). **NOT YET VERIFIED** from repository inspection; must be configured before gateway deployment.
- Never expose in frontend code, logs, or documentation (this document references secret names only — never values).
- No provider keys in .env for frontend build; front-end must call backend / Edge Function / API gateway.

# 10. Observability / Testing (Planned)
- Provider failure tracking: required.
- Conversation quality: FUTURE.
- Security audit: required before production; RLS + secret exposure checks.
- Testing: integration tests required for tool calls + RLS + fallback; not yet written.

# 11. Deployment (Planned)
- Existing: Vite + React static / hosted; Supabase backend.
- AI gateway / backend: could be Supabase Edge Function (Deno) or separate service — TBD.
- Database: existing Supabase project; new AI tables proposed (05_SCHEMA.md), not yet created.
- No production deployment of AI features yet.

# 12. Unresolved / TBD (Explicit — Do Not Invent)
- ColPali exact runtime / model: DEFERRED / OUT OF MVP.
- Embedding model / vector store architecture: RESOLVED for MVP (`gemini-embedding-001`, 768 dimensions, `pgvector`, `ai_sources`, `ai_knowledge_chunks`).
- Ingestion pipeline scope and schedule: RESOLVED for MVP (standalone script ingesting `docs/LifeLink_Project_Knowledge_Dossier.md`).
- Exact conversation-schema details: Proposed.
- Multilingual deployment scope: TBD (V1 English-first).
- Self-hosted inference timeline: FUTURE / PROPOSED.
