---
name: ai-chatbot-tracker
description: Life-Link AI Chatbot — Implementation Tracker (Nothing Complete)
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Implementation Tracker
Version: 0.1
Status: DRAFT — Phase 0 audit + review COMPLETED; documentation corrections IN PROGRESS; AI implementation NOT STARTED
Last Updated: 2026-10-10
Authority: Planning — all items unverified
Dependencies: 01_PRD.md, 06_IMPLEMENTATION.md, 08_RULES.md

RULES FOR STATUS:
- NOT STARTED = work not begun.
- IN PROGRESS = actively being worked.
- BLOCKED = dependency missing / decision required.
- VERIFIED = completed and verified against repo / tests.
- DEFERRED = moved to future phase intentionally.
- FUTURE = planned beyond current scope.
DO NOT mark VERIFIED unless actually verified.

# Phase 0 — Repository & Database Audit
- [VERIFIED] Phase 0 repository & database audit completed (read-only audit of migrations, tables, RLS, auth, edge functions, tool mapping — no DB writes or schema changes performed)
- [VERIFIED] Phase 0 audit review & verification completed (critical review of audit accuracy, completeness, security conclusions, readiness)
- [IN PROGRESS] Phase 0 documentation corrections (updating 8 docs/ai-chatbot/ files to reflect verified findings)
- [VERIFIED] API-key exposure identified in repository environment; tracked as separate security follow-up — do not include value in any report, commit, or model context
- [VERIFIED] Table name confirmed as `requests` (not `blood_requests`) from migration and frontend evidence
- [VERIFIED] Core tables (users, requests, matches, donor_profiles, blood_camps, camp_registrations, blood_banks) have no CREATE TABLE DDL in migrations — baseline DDL applied directly to live database
- [VERIFIED] Only 4 tables (pledges, blood_stock_import_staging, blood_stock_staging_buffer, stock_bank_mapping) have full CREATE TABLE DDL in migrations
- [VERIFIED] No RLS policies exist in migrations for `public.blood_banks` table
- [VERIFIED] pgvector extension is completely absent from all inspected migration files
- [VERIFIED] Only Edge Function in repo is send-pledge-certificate (email-specific, not an AI gateway template)

# Provider Setup
- [NOT STARTED] Configure provider abstraction module (provider-agnostic — Gemini / Groq / OpenRouter)
- [NOT STARTED] Verify GEMINI_API_KEY secret (Supabase secret — configured, never expose value)
- [NOT STARTED] Verify GROQ_API_KEY secret
- [NOT STARTED] Verify OPENROUTER_API_KEY secret
- [NOT STARTED] Build provider fallback logic (rate limit / timeout / outage handling)

# AI Gateway / Backend
- [NOT STARTED] Design gateway endpoint (Supabase Edge Function or separate service — TBD)
- [NOT STARTED] Implement streaming response endpoint
- [NOT STARTED] Implement provider retry + fallback mechanism
- [NOT STARTED] Implement token budgeting / context management

# AI Orchestrator
- [NOT STARTED] Define/verify AI Orchestrator architecture (intent routing / context budgeting / retrieval selection / tool selection / evidence merging / safety / provider router — does NOT determine authorization)

# Phase 0 Tool Mapping Audit
- [NOT STARTED] Complete Phase 0 AI tool mapping audit (for each proposed tool: existing table/RPC/function, authorization, read/write, sensitive fields, AI exposure, status/TBD)
- [NOT STARTED] Verify no duplicate functionality if existing safe path exists

# Schema Review
- [NOT STARTED] Review proposed AI schema before any migrations (05_SCHEMA.md gate)
- [NOT STARTED] Confirm conversation ownership / anonymous behavior / citation / tool-call metadata / retention / privacy / RLS / indexing / pgvector / embedding dimensions / ColPali storage
- [NOT STARTED] Decide duplication between ai_messages.tool_calls / ai_messages.citations / ai_tool_logs

# Anonymous Conversation
- [NOT STARTED] Define anonymous conversation behavior (V1: temporary session state only, no persistent server-side storage; do NOT silently merge on login)

# Request Outcome / Failure States
- [NOT STARTED] Define final request-outcome / failure-state behavior (valid answer / deterministic result / clarification / safe refusal / graceful failure; distinguish provider / retrieval / tool / application failure; never hang / fabricate / expose raw errors)

# Streaming
- [NOT STARTED] Implement streaming UI component
- [NOT STARTED] Handle streaming interruption / failure
- [NOT STARTED] Show progress / stage indicators (retrieval / tool / generation)

# Threads
- [NOT STARTED] Create `ai_conversations` migration (PROPOSED — not applied)
- [NOT STARTED] Create `ai_messages` migration (PROPOSED — not applied)
- [NOT STARTED] Implement auto-thread creation on first message
- [NOT STARTED] Implement auto-title heuristic
- [NOT STARTED] Implement thread resume / sidebar
- [NOT STARTED] Implement context summarization (compact summary instead of full history)
- [NOT STARTED] Verify RLS for threads (user-only access)

# RAG — Text (Active MVP Architecture)
- [ACTIVE] Embedding model: `gemini-embedding-001` (768 dimensions)
- [ACTIVE] Verify pgvector extension and create single migration
- [ACTIVE] Ingestion pipeline for `docs/LifeLink_Project_Knowledge_Dossier.md`
- [ACTIVE] Create `ai_sources` table
- [ACTIVE] Create `ai_knowledge_chunks` table with `embedding vector(768)`
- [ACTIVE] Create `match_ai_knowledge_chunks` cosine distance RPC with threshold filtering
- [ACTIVE] Build server-side retrieval in `karishma-gateway`
- [ACTIVE] Inject grounded context and enforce strict citation tags
- [NOT STARTED] Build source-card UI component
- [ACTIVE] Verify citation integrity (no invented citations)

# Ingestion (Active MVP)
- [ACTIVE] Ingest `docs/LifeLink_Project_Knowledge_Dossier.md`
- [ACTIVE] Build deterministic chunking (~300–600 tokens) with markdown header metadata
- [ACTIVE] Generate embeddings via Google AI REST endpoint (`gemini-embedding-001`, 768-dim)

# Embeddings (Active MVP)
- [RESOLVED] Chosen model: `gemini-embedding-001` (768 dimensions)
- [ACTIVE] Build vector cosine index on `ai_knowledge_chunks`
- [ACTIVE] Verify retrieval accuracy and threshold filtering

# ColPali — Visual Retrieval (DEFERRED / OUT OF MVP)
> [!NOTE]
> ColPali visual retrieval is officially DEFERRED out of the MVP scope. Do not implement, install, configure, deploy, or depend on ColPali.
- [DEFERRED / OUT OF MVP] Select ColPali runtime / model
- [DEFERRED / OUT OF MVP] Design `ai_visual_documents` schema
- [DEFERRED / OUT OF MVP] Build visual index ingestion
- [DEFERRED / OUT OF MVP] Build visual retrieval endpoint
- [DEFERRED / OUT OF MVP] Verify document/page identification accuracy
- [DEFERRED / OUT OF MVP] Verify no invented visual citations

# Citations
- [NOT STARTED] Design citation display (source cards / page references)
- [NOT STARTED] Implement citation tracking in messages (jsonb metadata)
- [NOT STARTED] Verify live data clearly distinguishable from knowledge sources
- [NOT STARTED] Verify never invent citations

# Live Tools
- [NOT STARTED] Verify existing blood-bank search tool / RPC
- [NOT STARTED] Verify existing stock query (must NEVER use RAG for current stock)
- [NOT STARTED] Verify camp query tool
- [NOT STARTED] Verify request-status tool
- [NOT STARTED] Implement role-aware access layer (verified Auth session -> RLS enforcement)
- [NOT STARTED] Implement tool-call integration with thread context
- [NOT STARTED] Implement failure handling + retry

# Role Access
- [NOT STARTED] Map verified roles (donor/requester/organizer/super_admin) to tool permissions
- [NOT STARTED] Verify RLS never bypassed by LLM
- [NOT STARTED] Verify unauthorized access blocked (tests)
- [NOT STARTED] Verify unauthenticated access limits (public only)

# Safety
- [NOT STARTED] Design medical-safety filter / rules
- [NOT STARTED] Implement emergency response handler
- [NOT STARTED] Implement unsafe / medical-question decline
- [NOT STARTED] Verify AI never presents itself as doctor
- [NOT STARTED] Implement write-action confirmation UI
- [NOT STARTED] Verify no silent destructive actions

# Fallback
- [NOT STARTED] Implement rate-limit detection
- [NOT STARTED] Implement timeout handling
- [NOT STARTED] Implement outage detection + provider switch
- [NOT STARTED] Verify all 3 providers configurable
- [NOT STARTED] Verify chatbot remains available during single-provider failure

# Testing
- [NOT STARTED] Write integration tests for tool calls
- [NOT STARTED] Write RLS security tests
- [NOT STARTED] Write provider fallback tests
- [NOT STARTED] Write citation-integrity tests
- [NOT STARTED] Write emergency / safety tests
- [NOT STARTED] Write confirmation-flow tests

# Deployment
- [NOT STARTED] Design deployment pipeline (existing Vite + Supabase)
- [NOT STARTED] Configure monitoring / observability (provider failure rates; tool failures)
- [NOT STARTED] Plan production rollout (phased — do NOT deploy all at once unsupervised)
- [NOT STARTED] Update documentation to reflect implemented state (must not invent unimplemented features)

# Documentation Verification
- [NOT STARTED] Cross-verify 8 files for contradictions
- [NOT STARTED] Confirm all "TBD" items clearly marked
- [NOT STARTED] Confirm no invented APIs / features described as implemented
- [NOT STARTED] Confirm secret values never exposed
- [NOT STARTED] Confirm production stock pipeline unchanged

SUMMARY: 0 implementation items verified; documentation decisions are defined, but chatbot implementation has not started. All documentation planning-only; no migrations created; no secrets exposed.

# Next-Step Gate (6 steps — sequential, do not skip)
Defined in 06_IMPLEMENTATION.md Phase 0. Current status: **0 of 6 gates passed.**

1. [NOT STARTED] Provider-secret verification (GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY — names only, never values)
2. [NOT STARTED] Schema review gate (05_SCHEMA.md Section 2)
3. [NOT STARTED] Duplication decision (05_SCHEMA.md Section 4.5 — four open questions)
4. [BLOCKED] ColPali runtime approval (model / runtime / storage architecture)
5. [NOT STARTED] Embedding / vector decision (model + pgvector availability)
6. [NOT STARTED] Security sign-off (API-key exposure follow-up + RLS + secret-exposure audit)
