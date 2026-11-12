---
name: ai-chatbot-schema
description: Life-Link AI Chatbot — Proposed Schema (V1 Planning)
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Proposed Database Schema (V1 Planning)
Version: 0.1
Status: DRAFT / PROPOSED — no tables created
Last Updated: 2026-10-09
Authority: Planning — schema not applied
Dependencies: 01_PRD.md, 02_TECH_STACK.md, 08_RULES.md

IMPORTANT: The tables below are PROPOSED. None exist in the current Supabase database.
Existing database verified: 31 migration files (pledges, blood_camps, users, donor_profiles, stock_staging, etc.).
The AI tables must be added via dedicated migrations when approved.

# 1. Existing Relevant Tables (Verified — CURRENT)
- `users`: core user records + roles (donor/requester/organizer/super_admin) — verified.
- `donor_profiles`: donor-specific details — verified.
- `pledges`: public pledge records — verified (create_pledges_table.sql).
- `blood_camps`: camp information with organizer/verification rules — verified.
- `requests`: requests, status, matches — verified in migration references. (Note: the actual table name is `requests`, not `blood_requests`.)
- `blood_stock_import_staging` / mapping: stock pipeline — verified (must remain untouched).

# 2. SCHEMA REVIEW GATE (MANDATORY BEFORE ANY MIGRATION)
THIS SCHEMA IS NOT APPROVED FOR MIGRATION YET. Before any SQL migration is created, Phase 0 / schema review must verify: conversation ownership; anonymous behavior (no permanent anonymous server-side storage in V1); message storage; citations; tool-call metadata; provider metadata; token metadata; retention; privacy; RLS; indexing; pgvector availability; embedding dimensions; ColPali storage requirements. Do not prematurely lock: vector dimensions, vector index type, ColPali storage architecture, exact embedding model — remain TBD until technology decisions made.

# 3. Proposed AI Tables (PROPOSED — NOT CREATED)

## 3.1 `ai_conversations` (Threads)
- Purpose: store conversation metadata, thread title, ownership, context summary.
- Proposed Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `user_id` (uuid, references auth.users / public.users, NOT NULL — persistent V1 conversations are authenticated-user only; anonymous session state does NOT create server-side ai_conversations rows)
  - `title` (text, default 'New Conversation')
  - `context_summary` (text, nullable — compact summary for long threads)
  - `created_at` (timestamptz, default now())
  - `updated_at` (timestamptz, default now())
- Relationships: belongs to `user` (required — persistent V1 conversations are authenticated-user only).
- Indexes:
  - `idx_ai_conversations_user_id` on `user_id`
  - `idx_ai_conversations_updated_at` on `updated_at desc`
- RLS Requirements:
  - Authenticated user can SELECT, INSERT, UPDATE, DELETE only their own conversations (`user_id = auth.uid()`).
  - Unauthenticated conversations: NO server-side ai_conversations rows created in V1; session exists only in client/session state; discarded when session ends; never silently merged on login.
  - Super admin cannot read private conversations unless explicitly authorized (privacy principle).

## 3.2 `ai_messages`
- Purpose: store individual messages within a conversation.
- Proposed Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `conversation_id` (uuid, references ai_conversations(id) on delete cascade, not null)
  - `role` (text, check (role in ('user', 'assistant', 'system', 'tool')))
  - `content` (text, not null)
  - `tool_calls` (jsonb, nullable — metadata for tool calls executed)
  - `citations` (jsonb, nullable — source references / citations)
  - `tokens_used` (integer, nullable — for token budgeting / monitoring)
  - `provider_used` (text, nullable — 'gemini', 'groq', 'openrouter', 'fallback')
  - `created_at` (timestamptz, default now())
- Relationships: belongs to `ai_conversations`.
- Indexes:
  - `idx_ai_messages_conversation_id` on `conversation_id`
  - `idx_ai_messages_created_at` on `created_at asc`
- RLS Requirements:
  - User can access messages only if they own the parent conversation (`exists (select 1 from ai_conversations where id = conversation_id and user_id = auth.uid())`).

## 3.3 `ai_sources` (Knowledge Sources Metadata)
- Purpose: track authoritative knowledge sources for RAG and ColPali.
- Proposed Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `title` (text, not null)
  - `source_type` (text, check (source_type in ('document', 'guideline', 'faq', 'medical_authority', 'platform_doc', 'visual_doc')))
  - `authority` (text, not null — e.g., 'WHO', 'NBTC', 'Life-Link')
  - `url` (text, nullable)
  - `version` (text, nullable)
  - `created_at` (timestamptz, default now())
- Relationships: referenced by `ai_knowledge_chunks` and `ai_messages.citations`.
- Indexes:
  - `idx_ai_sources_type` on `source_type`
- RLS Requirements:
  - Read-only for authenticated and public users (`SELECT true`).
  - Write access restricted to super_admin.

## 3.4 `ai_knowledge_chunks` (Text RAG Chunks — Active MVP)
- Purpose: store chunked text with 768-dimensional embeddings for vector similarity search.
- Active MVP Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `source_id` (uuid, references ai_sources(id) on delete cascade, not null)
  - `chunk_text` (text, not null)
  - `chunk_index` (integer, not null)
  - `page_number` (integer, nullable)
  - `embedding` (vector(768), not null — uses `gemini-embedding-001`)
  - `metadata` (jsonb, nullable — stores section headings, topics, tags)
  - `created_at` (timestamptz, default now())
- Status: ACTIVE MVP SCHEMA (Created in migration).
- Indexes:
  - `idx_ai_chunks_source` on `source_id`
  - Cosine distance index on `embedding vector_cosine_ops`.
- RPC:
  - `match_ai_knowledge_chunks(query_embedding vector(768), match_threshold float, match_count int)` with SECURITY DEFINER and safe search_path.
- RLS Requirements:
  - Read access controlled server-side via authenticated Karishma gateway and SECURITY DEFINER RPC.
  - Insert / update / delete restricted to super_admin and service_role.

## 3.5 `ai_visual_documents` (ColPali Index Metadata — DEFERRED / OUT OF MVP)
> [!NOTE]
> **DEFERRED / OUT OF MVP**: ColPali visual document index table is officially deferred out of the MVP scope. Do not create, deploy, or depend on this table for the text-RAG MVP. Historical schema notes below are preserved for future reference.

- Purpose (Future): store visual document metadata, page images, and visual index references.
- Proposed Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `source_id` (uuid, references ai_sources(id) on delete cascade, not null)
  - `document_name` (text, not null)
  - `total_pages` (integer, not null)
  - `storage_path` (text, not null — path in Supabase Storage)
  - `visual_index_ref` (text, nullable — pointer to external visual index if separate)
  - `metadata` (jsonb, nullable)
  - `created_at` (timestamptz, default now())
- Status: DEFERRED / OUT OF MVP.
- RLS Requirements:
  - Read-only for all users; write restricted to super_admin.

## 3.6 `ai_tool_logs` (Audit / Observability — Optional / Planned)
- Purpose: track tool execution, provider fallback events, and failure rates for observability.
- Note: duplication between ai_messages.tool_calls / ai_messages.citations / ai_tool_logs should be reviewed by schema review — not automatically redesigned; decide whether all three are necessary.
- Proposed Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `conversation_id` (uuid, references ai_conversations(id) on delete cascade, nullable)
  - `tool_name` (text, not null)
  - `status` (text, check (status in ('success', 'failure', 'fallback', 'timeout')))
  - `provider` (text, not null)
  - `execution_time_ms` (integer, nullable)
  - `error_message` (text, nullable)
  - `created_at` (timestamptz, default now())
- Retention: auto-expire / purge after 30 days (TBD).
- RLS Requirements:
  - Super admin only for direct access; system write via security definer.

# 3. Schema Status & Safety Summary
- ALL AI tables above are PROPOSED.
- Current database: untouched.
- Production stock tables / staging: untouched.
- pgvector extension: TBD (must be verified / applied via migration before creating vector columns).
- RLS is mandatory for every table from the first migration.

# 4. Duplication Review (ai_messages.tool_calls / citations / provider-token metadata / ai_tool_logs)
This review is a **PROPOSED schema decision — NOT YET DECIDED**. No migration has been created. Do not treat any column below as final until the schema review gate (Section 2) is passed.

## 4.1 `ai_messages.tool_calls` (jsonb, nullable)
- Purpose: record metadata about tool calls executed for a given assistant message.
- Proposed content: tool name, arguments, result summary, status.
- Review note: overlaps with `ai_tool_logs` (Section 3.6) for observability. **Duplication NOT resolved** — schema review must decide whether tool-call metadata belongs here, in `ai_tool_logs`, or split across both.
- Decision status: **TBD — pending schema review gate**.

## 4.2 `ai_messages.citations` (jsonb, nullable)
- Purpose: source references attached to an assistant message (RAG chunks, ColPali document/page, live-data labels).
- Proposed content: source id, source title, chunk/page reference, authority, retrieval confidence (if any).
- Review note: overlaps with `ai_sources` (Section 3.3) as the authoritative source registry, and with `ai_knowledge_chunks` (Section 3.4) as the chunk store. Citations must **never be invented** — this column is metadata only and must be backed by a verified retrieval path.
- Decision status: **TBD — pending schema review gate**.

## 4.3 Provider / token metadata
- Purpose: record which provider served a response and how many tokens were consumed (for budgeting and observability).
- Proposed location: `ai_messages.provider_used` (text) and `ai_messages.tokens_used` (integer).
- Review note: overlaps with `ai_tool_logs.provider` and `ai_tool_logs.execution_time_ms`. **Duplication NOT resolved** — schema review must decide whether per-message provider/token fields are sufficient, or whether a dedicated observability table is required.
- Decision status: **TBD — pending schema review gate**.

## 4.4 `ai_tool_logs` (audit / observability — Optional / Planned)
- Purpose: track tool execution, provider fallback events, and failure rates for observability.
- Note: duplication between `ai_messages.tool_calls` / `ai_messages.citations` / `ai_tool_logs` should be reviewed by schema review — not automatically redesigned; decide whether all three are necessary.
- Proposed Columns:
  - `id` (uuid, primary key, default gen_random_uuid())
  - `conversation_id` (uuid, references ai_conversations(id) on delete cascade, nullable)
  - `tool_name` (text, not null)
  - `status` (text, check (status in ('success', 'failure', 'fallback', 'timeout')))
  - `provider` (text, not null)
  - `execution_time_ms` (integer, nullable)
  - `error_message` (text, nullable)
  - `created_at` (timestamptz, default now())
- Retention: auto-expire / purge after 30 days (TBD).
- RLS Requirements:
  - Super admin only for direct access; system write via security definer.
- Decision status: **TBD — pending schema review gate**.

## 4.5 Summary of unresolved duplication questions
1. Are `ai_messages.tool_calls` and `ai_tool_logs` both required, or is one sufficient?
2. Should citations live only in `ai_messages.citations`, or be denormalized into a separate join table?
3. Is per-message provider/token metadata (`ai_messages.provider_used`, `ai_messages.tokens_used`) redundant with `ai_tool_logs`?
4. Does `ai_tool_logs` need a `conversation_id` back-reference, or should it be keyed on message id only?

**All four questions remain OPEN.** None of these tables or columns have been created. The schema review gate (Section 2) must answer them before any migration is written.
