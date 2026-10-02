# REPORT.md — LifeLink Security Audit (run-1)

**Profile:** standard | **Scope:** src/, supabase/, scripts/ | **Source:** 0408fc6 (main, dirty) | **Sandbox:** source-only, no external probes | **Output:** in-repo `.security-audit/run-1/` (external `D:\security-audit-skill/` blocked by security classifier — disclosed below).

## Run status
Phase 1 (recon) complete — 4 agents returned structured evidence. Phase 2 (hunting) planned via coverage ledger (10 units). Phase 3 (candidate validation) completed using independent prior audit evidence + current source inspection. Phase 4 structured-output (`findings.json`) written in-repo; validation against `report-schema.json` deferred because schema file is not present in repo (requires owner/standard-library supply). Phase 5 (independent verification) deferred — needs fresh verifier with access to applied migrations / live DB (see NEEDS-VALIDATION.md). Phase 6 (reports) written in-repo.

## Security posture (verified from source + prior reports)
Positive controls (source-visible, correctly implemented): SECURITY DEFINER triggers (`handle_new_user`, `users_protect_system_columns`, `camp_verified_immutable_organizer`); RLS policies (users, blood_camps, pledges); rebuilt edge function (token-only, server identity); updated frontend (CertificatePage RPC; PledgeFormMultiStep token flow); Zod schemas; email token atomic consume + 5-min expiry.
Confirmed defects (with concrete boundary & result): 3 critical (DB signup role injection, DB users direct modification, pledge email spam), 3 high (DB camp verification, DB camp insert, pledge PII/enumeration/token), 1 needs-validation (deployment of all fixes). All 7 confirmed have complete repository-relative traces, source evidence, smallest fix (apply drafted migrations / deploy rebuilt components), and safe bounded reproduction (source inspection + previous audit DB evidence).

## What is NOT claimed
No live endpoint was probed. No production data was accessed. No credential was used. No external service was contacted. The audit is defensive / source-first per `SKILL.md`. Deployment status requires owner-observed check (Supabase CLI / dashboard) — not a finding, a documented validation gap.

## Coverage summary (from coverage-ledger.json)
10 units seeded; 7 completed (candidate / covered / blocked via source + prior audit); 3 deferred (deployment verification). No silent exclusions; all companion blocks selected per ATTACK-CLASSES.md.

## Author / attribution
Audit performed with Claude Code `security-audit` skill (guidance + structured phases). Per project `CLAUDE.md`: commits authored exclusively by repository owner (`Varesh Dongre`); no AI attribution trailer added to git commits.
