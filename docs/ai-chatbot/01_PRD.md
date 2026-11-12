---
name: ai-chatbot-prd
description: Life-Link AI Chatbot Product Requirements — V1 planning document
type: project
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Product Requirements (V1 Planning)
Version: 0.1
Status: DRAFT / NOT IMPLEMENTED — documentation only
Last Updated: 2026-10-09
Authority: Product planning — no code implemented
Dependencies: 02_TECH_STACK.md, 05_SCHEMA.md, 08_RULES.md

# 1. Product Vision
Life-Link AI is an intelligent assistant integrated into the existing Life-Link blood-donation platform. It combines text RAG, visual document retrieval (ColPali), live Life-Link database access, persistent conversations, citations, and role-aware access — without becoming a generic ChatGPT clone.

# 2. Problem
- Blood donation information is scattered across documents, websites, and platform screens.
- Users (donors, requesters, organizers, admins, unauthenticated) need quick answers with verified sources.
- Current platform lacks a conversational interface for blood-stock lookup, camp details, eligibility, and documentation.
- No persistent conversation context exists for recurring users.

# 3. Goals (V1)
- Provide authoritative general knowledge via text RAG.
- ColPali / visual document retrieval for complex PDFs/tables/forms: ColPali is architecturally planned for V1, but its production implementation is BLOCKED until the exact model/runtime/infrastructure decision is approved. Until that decision is made, ColPali is NOT an implemented V1 capability.
- Allow live querying of Life-Link data (blood banks, stock, requests, camps) through verified backend tools.
- Maintain persistent, resumable, automatically-titled conversation threads.
- Deliver source citations for RAG/ColPali answers; clearly distinguish live data from knowledge sources.
- Operate with provider-agnostic fallback (Gemini primary, Groq fallback 1, OpenRouter fallback 2).
- Remain free-tier-first with bounded context, efficient retrieval, and intelligent fallback.
- Every user request ends in a safe outcome: valid AI answer, valid deterministic Life-Link result, clarification question, safe refusal / medical-safety response, or honest graceful failure with retry/alternative. Never hang indefinitely, expose raw errors, fabricate answers, or pretend failure succeeded.
- Respect existing Supabase RLS and never bypass authorization.
- Never present the AI as a doctor; include bounded medical-safety controls.

# 4. Non-Goals (V1 / Explicit Exclusions)
- Not a replacement for emergency medical services.
- Not a diagnosis or independent medical-advice system.
- Not a full auto-diagnosis chatbot.
- Not a replacement for the existing blood-stock connector / pipeline (must remain untouched).
- Not an unrestricted document-ingestion pipeline (ingestion scope TBD, documented separately).
- Not a standalone mobile native app (web-integrated first).
- Not a general-purpose creative-writing assistant.
- Not a system that fabricates current blood-stock data from RAG.

# 5. Target Users
- Unauthenticated visitors (public knowledge, directory)
- Donors (eligibility, pledge context, camp info, own data)
- Requesters (request status, camp info, blood-bank search)
- Organizers (camp management context, permitted data)
- Super Admin (aggregate/explicitly-authorized analytics)

# 6. Roles & Access (Verified from repo — RLS enforced)
- donor: own permitted donor info, own registrations/history where permissions allow
- requester: own blood requests/status/matches where permitted
- organizer: permitted camp info/management
- super_admin: explicitly authorized administrative/aggregate info
- unauthenticated: public knowledge + public directory + public/current info per existing app permissions
The LLM is NEVER an authorization mechanism. The database (Supabase RLS) enforces access.

# Anonymous / Unauthenticated Conversation (V1 Decision — NOT TBD)
- Authenticated users: persistent server-side conversations, owned by user, protected by RLS.
- Unauthenticated users: no permanent server-side AI conversation history in V1. Thread exists temporarily in client/session state only; may be discarded when session ends. Do NOT silently merge anonymous history on login unless explicitly implemented later.

# 7. Use Cases
- General blood-donation knowledge (eligibility, process, benefits)
- Blood-bank directory / location search
- Current blood-stock / availability query (live, not RAG)
- Blood request status / tracking
- Camp search / details
- Document Q&A (PDF guides, eligibility forms — Text-RAG MVP; ColPali DEFERRED)
- Persistent thread for recurring tasks ("B- Blood Request — Pune", "Donation Eligibility")
- Emergency / urgency guidance (bounded, with real-world emergency referral)

# 8. Core Capabilities (Hybrid AI Concept)
## 8.1 Text RAG (Active MVP Architecture)
- Approved Model: `gemini-embedding-001` with 768 dimensions.
- Storage: Supabase `pgvector` with `ai_sources` and `ai_knowledge_chunks` (`embedding vector(768)`).
- Source: Authoritative Life-Link docs (`docs/LifeLink_Project_Knowledge_Dossier.md`), clinical rules, and recognized guidelines.
- Retrieval: Vector similarity search via `match_ai_knowledge_chunks` RPC with cosine distance and relevance threshold filtering.
- Generation: Grounded Gemini generation with source citation attribution (`[Source ID: Title]`).
- Safety Fallback: Strict instruction never to hallucinate or invent policies when context is insufficient.

## 8.2 ColPali / Visual Document Retrieval (DEFERRED / OUT OF MVP)
> [!NOTE]
> **DEFERRED / OUT OF MVP**: ColPali and Phase 4 Visual Retrieval are officially deferred out of the MVP scope. Karishma's production RAG MVP uses the single-vector text RAG pipeline defined in Section 8.1. Historical design notes below are preserved for post-MVP planning.

- Use (Future): complex PDFs, tables, charts, forms, diagrams, scanned documents where layout contributes meaning.
- Status: DEFERRED / OUT OF MVP. Do not install, deploy, or depend on ColPali for the MVP.
- Must identify relevant document/page where practical.
- Must NOT invent citations for visual results.

## 8.3 Live Life-Link Tools
- Blood-bank search
- Current blood stock (NEVER from RAG — only live)
- Blood requests / status
- Camps / camp details
- Donor / requester / organizer info where permitted
- Must use existing Supabase RPC / tables; never fabricate.

## 8.4 Persistent Threads
- Auto-created on first message; auto-titled where practical.
- Resumable; searchable eventually.
- Context budgeted: recent messages + compact summary + relevant evidence + tool results — NOT full history.

# 9. Provider & Fallback Architecture
- Primary: Gemini (API key planned as Supabase secret GEMINI_API_KEY — **NOT YET VERIFIED**; configuration required before gateway deployment)
- Fallback 1: Groq (GROQ_API_KEY — **NOT YET VERIFIED**; configuration required before gateway deployment)
- Fallback 2: OpenRouter (OPENROUTER_API_KEY — **NOT YET VERIFIED**; configuration required before gateway deployment)
- Must handle: rate limits, timeouts, temporary failures, outages, network failures.
- Must NOT make chatbot unavailable on single-provider failure.
- Provider-agnostic abstraction required — do NOT hard-code entire app to one provider.
- No hosted free API can guarantee unlimited usage or zero downtime forever (documented explicitly).
- Long-term self-hosted inference: FUTURE / PROPOSED.

# 10. Free-Tier / Availability Requirement
- Free-tier-first deployment.
- Efficient retrieval; bounded RAG context; avoid unnecessary LLM calls.
- Use deterministic Life-Link responses where LLM not needed.
- Retry intelligently; fail over between providers.
- No mandatory paid bill required for initial deployment.

# 11. Personalization / Multilingual
- Role-aware context based on verified Auth session (not LLM trust).
- Multilingual direction: planned but exact scope TBD (V1 English-first with infrastructure for expansion).

# 12. Medical / Safety Controls (Verified — required)
- The AI is NOT a doctor.
- Must NOT diagnose; must NOT present uncertain info as certain.
- Must rely on authoritative sources for eligibility.
- For emergency situations: prioritize appropriate real-world emergency medical care + safe bounded guidance.
- Never fabricate emergency information.
- Write actions (create request, register for camp) require explicit confirmation — never silent destructive actions.

# 13. Citations
- RAG answers: source attribution required (official government / WHO / documented medical sources / Life-Link docs).
- ColPali: identify relevant document/page where practical.
- Live data: clearly distinguish from knowledge sources (e.g., "Live Life-Link data" vs "Source: National Blood Transfusion Council, page X").
- Never invent citations.

# 14. V1 Scope (Verified limitations — nothing implemented yet)
- Chat interface with streaming.
- Thread creation / persistence / resume / auto-title.
- Text RAG with citations.
- Live Life-Link tool queries (blood-bank, stock, camps, requests) with role-aware access.
- Provider fallback (3 providers).
- Basic medical-safety controls and emergency guidance.
- Source cards / citation display.
- Role-aware context from Auth (Supabase Auth — verified).
- Dark / light mode consistent with existing ThemeContext.

# 15. Future Scope (FUTURE / PROPOSED — not V1)
- ColPali full production deployment (runtime TBD - see V1 blocked note).
- Full ingestion pipeline / embedding index at scale.
- Multilingual full deployment.
- Advanced analytics / conversation quality evaluation.
- Self-hosted inference.
- Additional tool integrations beyond verified existing ones.

# 16. Success Criteria
- User can ask a knowledge question and receive a cited answer.
- User can query live Life-Link data and receive accurate, role-access-controlled results.
- Thread can be resumed after session end.
- Provider failure does not break chatbot (fallback works).
- No fabricated current stock; no RLS bypass; no secret exposure.
- Medical questions receive bounded, safe responses (not diagnosis).
- Documentation does not invent unverified architecture.

# 17. Explicit Exclusions (Hard — must not happen)
- No secret values printed or hard-coded anywhere. Provider secrets (GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY) are planned server-side Supabase secrets but their presence has NOT been independently verified. Configuration is required before gateway deployment.
- A potential API-key exposure in the repository environment was identified during the Phase 0 review and is tracked as a separate security follow-up. Do not include its value in any report, commit, or model context.
- No code modifications to production stock connector / pipeline.
- No database RLS changes without audit.
- No frontend provider keys.
- No claim that a feature is implemented without verification.
