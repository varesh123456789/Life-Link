---
name: ai-chatbot-design-spec
description: Life-Link AI Chatbot — Design Specification (Future UI/UX Source of Truth)
type: reference
metadata:
  phase: documentation
  status: DRAFT
---

Document:
Life-Link AI Chatbot — Design Specification (Future UI / UX Source of Truth)
Version: 0.1
Status: DRAFT / NOT IMPLEMENTED — future source of truth only; no design implemented
Last Updated: 2026-10-10
Authority: Planning — design not built
Dependencies: 01_PRD.md, 03_APP_FLOW.md, 08_RULES.md

NOTE: This is a FUTURE design source of truth. Nothing is implemented. Design must follow installed Taste Skill suite (design-taste-frontend, high-end-visual-design, minimalist-ui, redesign-existing-projects).

# 1. Chatbot Entry Point
- Planned: accessible button in existing Life-Link header / sidebar; dedicated AI workspace option.
- Must match Life-Link visual identity (existing ThemeContext supports dark/light — verified).
- Must use consistent terminology: Authenticated conversation / Anonymous session conversation / AI Orchestrator / Provider Router / Text RAG / ColPali / Live Life-Link tools.
- Must not create generic AI trope (no fake terminal windows, no colored window dots, no excessive badges — verified anti-slop rule).

# 2. Dedicated AI Workspace
- Planned: full-page or side-panel workspace for extended conversations.
- Must preserve thread sidebar, message area, tool results, citation display.
- Responsive: desktop split-view; mobile stack / slide-over.

# 3. Thread Sidebar
- List of conversations with auto-titles.
- Searchable (planned; not V1 required).
- Highlight active thread.
- New-thread button always visible.
- Must not clutter; keep editorial restraint (minimalist-ui skill).

# 4. Mobile Behavior
- Chat opens as modal / bottom sheet / slide-over.
- Thread list collapsible.
- Source cards and tool results stack vertically.
- No horizontal scroll required for core interaction.

# 5. Message Design
- User messages: clear alignment, subtle background, no decorative dots.
- AI messages: clean typography, source cards inline or below message.
- Streaming: progressive text reveal with subtle indicator (not a flashy animation).
- Must not use fake terminal windows or generic AI empty voids.

# 6. Streaming
- Real-time token display from provider (primary Gemini, fallback others).
- Must show progress; must handle timeout / failure gracefully (show message, not hang).
- Must not block UI while waiting for fallback.

# 7. Source Cards
- For RAG answers: card showing source title, source type, page/section if available.
- For ColPali: document reference, page/region if practical.
- Must clearly distinguish "Live Life-Link data" cards from knowledge-source cards.
- Must never invent source cards.

# 8. Live Blood Result Cards
- Distinct visual treatment for live tool results (e.g., blood-bank result, camp list, stock status).
- Must include source label ("Live Life-Link data").
- Must show role-appropriate info (no over-disclosure).
- Must include refresh / retry action if data is stale.

# 9. Action Buttons
- Confirm buttons for writes (create request, register for camp) — explicit confirmation required.
- Retry / back buttons for tool failures.
- Must be clearly labeled; must not be hidden in hover-only menus.

# 10. Confirmation UI
- Clear statement of action, impact, and cancellation option.
- Must not silently proceed; must require user interaction.
- Must preserve ability to cancel before execution.

# 11. Loading States
- Subtle loading indicators for retrieval, tool call, LLM generation.
- Must not use generic spinner tropes if avoidable; prefer minimal progress indicators.
- Must indicate which stage: retrieval / tool / generation / fallback.

# 12. Empty States
- When no thread selected: welcome / explanation; example prompts (optional, not marketing prose).
- When retrieval returns nothing: honest message + help to refine.
- When thread is new: first-message guidance.

# 13. Errors
- Provider failure: graceful message; fallback handled behind scenes; if all fail, clear error.
- Tool failure: report clearly; offer alternative; do NOT invent result.
- Must not expose internal error details unnecessarily (no stack traces to user).

# 14. Dark / Light Mode
- Must follow existing ThemeContext (verified — dark/light support exists).
- Source cards, tool results, and messages must remain readable in both modes.
- Must not assume light-only design.

# 15. Life-Link Visual Identity
- Must align with existing Life-Link site (verified pages, colors, typography through ThemeContext + Tailwind).
- Must not introduce unrelated brand colors or generic AI aesthetics.
- Must use established component patterns from src/components/ (auth, common, pledge).

# 16. Accessibility
- Must meet WCAG 2.1 AA baseline (planned; not verified in repo yet).
- Keyboard navigation for thread selection, message sending, confirmation.
- Screen-reader labels for source cards, live data labels, action buttons.
- Color contrast must pass for source cards and buttons.

# 17. Responsive Behavior
- Desktop: split sidebar + chat; source cards side-by-side where space allows.
- Tablet: sidebar collapsible; source cards stacked.
- Mobile: single column; source cards full-width; confirmation UI as bottom sheet.
- Must not break at common breakpoints.

# 18. Anti-Slop / Design Quality (Mandatory — Taste Skill Suite)
- No fake terminal windows.
- No colored window dots.
- No excessive badges (e.g., "VERIFIED").
- No marketing prose inside telemetry / source cards.
- No generic 2x2 dashboard boxes for chat content.
- No unmotivated 1-number dominant layouts.
- Keep all data dynamic and preserve interactive features (carousels, pledges — not applicable to chat, but principle preserved).
