---
name: ai-chatbot-rules
description: Life-Link AI Chatbot — Hard Rules (Documentation Integrity)
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Hard Rules
Version: 0.1
Status: DRAFT / ENFORCED — applies to all future work
Last Updated: 2026-10-10
Authority: Project rules — overrides default behavior for this documentation project
Dependencies: All other docs (01-07); CLAUDE.md; 08_RULES.md is self-referential

# 1. Never Invent Existing APIs
- If a tool / endpoint / table / function does not exist in the verified repo, do not document it as existing.
- Verify against actual files (supabase/migrations/, src/lib/, src/pages/, supabase/functions/) before describing.
- If not verified: write "TBD — decision required" or "FUTURE / PROPOSED".

# 2. Inspect Repository Before Modifying
- Read relevant source, migrations, and configuration before proposing changes.
- Do not assume schema; verify from supabase/migrations/*.sql.
- This documentation was created after inspection of 31 migrations, App.jsx routes, AuthContext, ThemeContext, supabaseClient, and dashboard pages.

# 3. Never Fabricate Stock
- The chatbot must NEVER present fabricated blood-stock numbers, availability, or status.
- RAG must NEVER be source of truth for current stock.
- Live data must come from verified existing DB / tools; failure must report honestly.

# 4. Never Use Stale RAG Data as Current Stock
- RAG answers for current availability must clearly state they are not real-time.
- Must direct user to live search / tool result for current status.

# 5. Never Bypass RLS
- All AI database access must go through verified Supabase RLS.
- LLM must NEVER be trusted for authorization.
- Database (not LLM) enforces access by role.

# 6. Never Expose Secrets
- API keys (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY) configured as Supabase secrets — never print, copy, or hard-code values.
- This documentation references secret names only; no values appear anywhere.
- No frontend code must contain provider keys.

# 7. Never Put Provider Keys in Frontend Code
- All provider calls must go through backend / gateway / Edge Function.
- Frontend receives responses only; never keys.

# 8. Never Trust LLM for Authorization
- Role-based access is enforced by existing Auth + RLS.
- LLM may reference verified user role for context ONLY — never decide access.

# 9. Never Silently Perform Destructive Actions
- Any write / delete / modify / submit / register / create requires explicit user confirmation.
- No silent execution — ever.
- Confirmation UI must clearly state action, impact, and allow cancellation.

# 10. Never Present AI as Doctor
- AI is not a doctor; must not diagnose; must not present uncertain info as certain.
- Must rely on authoritative sources (WHO / government / documented medical) where applicable.
- Must include safe bounded guidance for emergencies — not independent medical judgment.

# 11. Never Invent Citations
- Every RAG source must be verifiable from ingestion pipeline.
- ColPali must identify document/page where practical; must not invent references.
- Live data clearly labeled separately from knowledge sources.

# 12. Never Claim a Feature Is Implemented Without Verification
- All 8 files clearly mark status (DRAFT / NOT IMPLEMENTED / TBD / PROPOSED / FUTURE).
- No feature is described as built unless verified against repo / tests.
- Tracker (07_TRACKER.md) has 0 verified items.

# 13. Never Implement FUTURE Features Unless Explicitly Requested
- ColPali / Phase 4 Visual Retrieval is DEFERRED / OUT OF MVP. Do NOT install, configure, deploy, or depend on ColPali for MVP.
- Multilingual full deployment, self-hosted inference — all FUTURE / PROPOSED; not in MVP.
- Active RAG MVP is single-vector text RAG (`gemini-embedding-001`, 768 dimensions, `pgvector`, `ai_sources`, `ai_knowledge_chunks`).

# 14. Never Guess a TBD Architecture Decision
- ColPali runtime: DEFERRED / OUT OF MVP.
- Embedding model: RESOLVED for MVP (`gemini-embedding-001`, 768 dimensions).
- Ingestion pipeline scope: RESOLVED for MVP (`docs/LifeLink_Project_Knowledge_Dossier.md`).
- If any new requirement is ambiguous: stop and ask, don't invent.

# 15. Prefer Existing Life-Link Infrastructure Over Duplicate Systems
- Use existing Supabase Auth, existing tables, existing RLS, existing edge functions where possible.
- Do not build parallel auth / parallel DB / parallel stock system.
- Production stock connector / pipeline must not be modified casually.

# 16. Do Not Modify Production Stock Connector Casually
- The existing blood-stock pipeline (staging, mapping, import, RLS) is production-sensitive.
- This documentation does not modify it.
- Any future implementation must audit and approve before touching.

# 17. Provider Failure Must Trigger Fallback Where Appropriate
- Single-provider failure must not kill chatbot.
- Fallback chain: Gemini -> Groq -> OpenRouter.
- Must handle rate limits, timeouts, outages, network failures.

# 18. Do Not Send Unnecessary Conversation History to Model
- Use recent messages + compact summary + evidence + tool results.
- Never send entire thread history unbounded — token budget required.

# 19. Keep RAG Context Bounded
- Retrieval top-k limited; chunk size controlled.
- Must not include irrelevant chunks to fill context.

# 20. If Documentation and Repository Conflict, Stop and Report
- If a file claims a feature exists and repo shows it does not: report conflict.
- All 8 files were written after repo inspection; conflicts avoided (status clearly marked).
- If future session finds conflict: stop, do not overwrite documentation with invented state.

# 21. If Requirements Are Ambiguous, Stop and Ask Instead of Inventing
- Example: exact ColPali model — stop, ask, mark TBD.
- Example: exact embedding dimensions — stop, ask, mark TBD.
- Never choose a specific version to close ambiguity without confirmation.

# 22. No Claude Co-Author Trailer in Commits
- Per CLAUDE.md and user's memory rule: NEVER add "Co-Authored-By: Claude Code..." to commits.
- All commits authored and committed exclusively by repository owner (Varesh Dongre).
- This applies to future code work; documentation files were created without git commit (not required unless asked).

# 23. Document Control — Every File Must Include Header
- Each of the 8 files includes at top: Document, Version, Status, Last Updated, Authority, Dependencies.
- Terminology consistent across all 8 files (verified by cross-check).

# 24. No Implementation Performed Without Explicit Request
- User's message explicitly said: "This task is DOCUMENTATION ONLY. Do NOT implement the chatbot yet."
- No code modified; no migrations applied; no DB schema changed; no app code edited.
- All 8 files created in docs/ai-chatbot/ only.

# 25. Anti-Hallucination — Explicit Labels Required
- CURRENT / VERIFIED — verified from repo.
- V1 — planned for first release.
- FUTURE / PROPOSED — beyond V1.
- TBD — decision required; do not invent.
- NOT PLANNED — explicitly excluded.
- Every claim in 01-08 uses one of these labels.

# 26. Request Outcome Rule
Every user request must end in one of: valid AI answer / valid deterministic Life-Link result / safe clarification / safe refusal / graceful failure with retry/alternative. Never hang indefinitely, expose raw provider errors / stack traces, fabricate answers because all providers failed, or pretend a failed tool succeeded.

# 27. Provider Rule
No single provider is a single point of failure. Chain: Gemini → Groq → OpenRouter. On failure at any step, fail over; never expose raw error details unnecessarily.

# 28. Tool Rule
AI tools must map to verified existing Life-Link backend / data paths before implementation (Phase 0 audit required). Identify actual table / RPC / function; do not invent API names; do not create duplicates if safe existing path exists.

# 29. Schema Rule
No AI migration may be created until proposed schema has been reviewed and approved (05_SCHEMA.md gate verified). Do not prematurely lock vector dimensions, index type, ColPali storage, or embedding model.

# 30. Anonymous Conversation Rule
No permanent anonymous AI conversation storage in V1. Unauthenticated threads temporary in client/session state only; discarded when session ends; do NOT silently merge on login unless explicitly implemented later.

# 31. Orchestrator Rule
The AI Orchestrator routes requests (intent / retrieval / tool / evidence / safety) but does NOT determine authorization. Authorization remains Supabase Auth + RLS + backend enforcement.

# 32. TBD Rule
If exact model / runtime / storage / API behavior is not decided: STOP AND MARK TBD. Do not guess versions, dimensions, or architectures to close ambiguity.
