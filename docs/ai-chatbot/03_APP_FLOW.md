---
name: ai-chatbot-app-flow
description: Life-Link AI Chatbot — App Flows (V1 Planned)
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — App Flows (V1 Planning)
Version: 0.1
Status: DRAFT / NOT IMPLEMENTED
Last Updated: 2026-10-09
Authority: Planning — no code implemented
Dependencies: 01_PRD.md, 04_DESIGN_SPEC.md, 08_RULES.md

NOTE: All flows below describe PLANNED / FUTURE V1 behavior. Nothing is implemented.

# 1. Opening the Chatbot
- User clicks AI entry point (planned location: sidebar, header button, or dedicated workspace — see 04_DESIGN_SPEC.md for future UI/UX source of truth).
- System checks Auth session (verified via existing AuthContext — never LLM-trusted).
- If authenticated: include role (donor/requester/organizer/super_admin) in context budget.
- If unauthenticated: provide public-knowledge / directory access only; no persistent server-side conversation stored; temporary session state only (discarded on session end).
- Auto-create thread; auto-title based on first intent (heuristic, TBD exact algorithm).

# 2. Creating First Conversation
- User sends first message.
- Thread created automatically (no manual creation required — verified requirement).
- System determines intent: general knowledge / RAG / ColPali / live tool / emergency / unsafe.
- If knowledge question: route to Text RAG; retrieve top-k chunks; generate answer with citations.
- If visual document needed (PDF/table/chart): route to ColPali path (TBD — decision required on runtime; do not invent model).
- If live data needed: call verified Life-Link tool (blood-bank search / stock / camps / requests); present with clear "Live Life-Link data" label.
- If ambiguous: ask clarifying question rather than inventing.
- Every turn ends in one of: valid AI answer / valid deterministic result / clarification / safe refusal / honest graceful failure. Never hang, fabricate, or expose raw errors.

# 3. Continuing a Conversation
- User resumes via thread sidebar / list.
- System loads thread metadata + recent messages + compact summary (NOT entire history — verified token-budgeting requirement).
- Context includes: recent turns + compact summary + relevant retrieved evidence + previous tool results + user role.
- Thread remains separate; no giant shared history.

# 4. Automatic Thread Title
- Heuristic on first turn (and refined by tool usage): extract topic/named entity.
- Example titles planned: "B- Blood Request — Pune", "Donation Eligibility", "PCMC Blood Camp".
- If title cannot be determined: use generic "New Conversation" until enough context.
- Searchable eventually (FUTURE / PROPOSED — not V1 required).

# 5. General Knowledge Question
- Route: Text RAG (authoritative sources only).
- Answer: cited; sources shown as source cards.
- Must NOT fabricate sources; must cite verified authorities (WHO, government docs, Life-Link docs where verified).
- Must include disclaimer where appropriate (e.g., "Consult local healthcare for personalized eligibility").

# 6. Text RAG Question
- Retrieval from verified knowledge index (scope TBD; ingestion not implemented).
- Sources shown with page/section references where available.
- If no results: respond honestly ("I couldn't find authoritative information on that exact point") rather than inventing.
- Must keep retrieval context bounded (verified anti-hallucination / efficiency rule).

# 7. ColPali / Visual Retrieval Question
- User asks about PDF form, table, chart, diagram, or scanned document.
- Route to ColPali path (TBD exact runtime — do NOT invent model).
- Identify relevant document / page / region where practical.
- Provide answer with visual reference (document name / page where possible).
- Must NOT invent citations or document references.
- Status: TBD — decision required before implementation.

# 8. Live Blood-Stock Search
- User asks current availability / stock.
- Must call verified Life-Link tool (existing DB / RPC).
- Must NEVER use RAG for current stock — verified hard rule.
- Must clearly label result as "Live Life-Link data".
- Must respect role access (donor/requester/organizer/admin — via RLS).
- Must NEVER fabricate numbers, even if LLM suggests a plausible figure.

# 9. Blood-Bank Search
- User queries directory (location / city / blood group).
- Use verified directory data (existing data/ + DB tables).
- Present with source (Live Life-Link directory data).
- Unauthenticated users allowed public directory info per existing app permissions.

# 10. Camp Search
- Query existing camps table (verified migrations: camp_registration_rules, camp_status_machine, etc.).
- Show upcoming + past camps with details.
- Role-aware: organizer sees own / permitted camps; others see permitted public info.

# 11. Donor Context (Role-Aware)
- Authenticated donor: context includes own permitted info (pledges, registrations, history where existing RLS allows).
- Must never expose another donor's data.
- Must never present AI as doctor for donor health questions.

# 12. Requester Context
- Authenticated requester: own requests / status / matches (per existing RLS / permissions — verified from fix_requester_donor_visibility.sql, etc.). The actual table name is `requests` (not `blood_requests`).
- Must never expose other requesters' requests.

# 13. Organizer Context
- Authenticated organizer: permitted camp info / management context.
- Must respect camp_owner / organizer rules (verified migrations: blood_camps_owner_organizer.sql, camp_verification_super_admin.sql).

# 14. Super Admin Context
- Only explicitly authorized aggregate / admin information (verified from dashboard and RLS).
- Must not expose individual private data beyond authorization.

# 15. Unauthenticated User
- Public knowledge via RAG only.
- Public directory / current info where existing application permissions allow.
- Must NOT allow tool actions requiring auth (no silent writes; confirmation required for any write attempt — even if unauthenticated could attempt).

# 16. Tool Calling (General)
- System decides whether to call tool based on intent.
- Tool results incorporated into response; clearly labeled ("Live Life-Link result").
- If tool fails: respond with error message; do NOT invent result; offer retry / alternative.
- Tool failures must trigger fallback / retry where appropriate (verified rule).

# 17. Multiple-Source Questions
- User asks combining knowledge + live data (e.g., "Can I donate? + find camp near me + check stock").
- System performs retrieval for knowledge part; tool calls for live part.
- Sources clearly separated: "From authoritative sources" vs "Live Life-Link data".
- Must not blend sources ambiguously.

# 18. Citations
- RAG answers include source cards / references.
- ColPali answers include document / page reference where practical.
- Live data clearly labeled separately.
- Must NEVER invent citations (verified hard rule).

# 19. Provider Timeout
- If primary (Gemini) times out: retry briefly, then fail over to Groq.
- If Groq fails / times out: fail over to OpenRouter.
- Must NOT hang indefinitely; must return response or graceful failure message.
- Must log failure for observability.

# 20. Provider Rate Limit
- If rate limit hit: back off; try fallback provider.
- Must NOT expose rate-limit error details to user unnecessarily.
- Must not claim unlimited availability — documented explicitly.

# 21. Provider Fallback
- Failure from one provider must trigger fallback (verified requirement).
- Must not make chatbot unavailable on single-provider failure.
- User should see continuous service; behind-the-scenes provider switch is acceptable.

# 22. No Retrieval Results
- If RAG returns nothing: honest response ("No authoritative source found") — do NOT invent.
- If ColPali returns nothing: honest response; do NOT invent document reference.
- Offer help refining the question.

# 23. Provider Failure (Distinct from Tool/RAG/ColPali Failure)
- Provider unavailable: Gemini → Groq → OpenRouter. If all unavailable: honest graceful failure message + retry/alternative offered. Never hang, expose raw errors/stack traces, or fabricate answer.
- Rate limit / timeout: backoff + fallback; never claim success.

# 24. Retrieval / RAG Failure
- No authoritative evidence: do not invent; explain clearly that no reliable source was found; offer to refine query.

# 25. ColPali / Visual Retrieval Failure
- No visual evidence: do not invent document/page; explain clearly; offer direct document link if available.

# 26. Tool / Live Data Failure (Distinct from Provider)
- Life-Link DB / RPC / tool unavailable: do NOT invent data; explain live data could not be retrieved; offer retry / direct Life-Link page.
- If live tool fails: report failure clearly; do NOT fabricate data.
- Offer alternative (e.g., "Try searching blood banks directly" or "Check the camps page").
- Must not present failed-tool result as success.

# 27. Emergency Question
- User asks emergency / urgency blood-related query.
- System must prioritize appropriate real-world emergency medical care (verified medical-safety rule).
- Provide safe bounded guidance only.
- Must NOT diagnose; must NOT fabricate emergency instructions.
- Must include appropriate referral language (e.g., "For immediate emergency, contact local emergency services / blood bank directly").

# 28. Unsafe / Medical Question (Beyond Scope)
- User asks for medical diagnosis, treatment prescription, or independent medical judgment.
- System must NOT answer as doctor; must decline with safe explanation.
- Must refer to authorized medical professional / local healthcare.
- Never present uncertain information as certain.

# 29. Write Action Confirmation
- Any write/destructive action (create blood request, register for camp, modify profile) requires explicit user confirmation.
- Must NEVER silently delete, cancel, modify, submit, register, or create (verified hard rule).
- Confirmation UI must clearly state action, impact, and allow cancellation.
- After confirmation: execute via verified backend tool (existing RPC / table insert) — never direct LLM-generated write.

# 30. Context Summarization
- For long threads: generate compact summary (topic + key facts + relevant tool results).
- Summary used instead of full history for context budget.
- Must preserve critical context (current task, previous tool outputs, user preferences where permitted).

# 31. Multilingual Request
- Direction: planned; exact scope TBD.
- V1: English-first with infrastructure for expansion.
- Translation / multilingual retrieval: FUTURE / PROPOSED.
- Must not claim full multilingual unless verified.
