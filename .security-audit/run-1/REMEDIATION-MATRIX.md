# Security Remediation Matrix — READ ONLY (no code/DB/commit changes)
Source: .security-audit/run-1/findings.json + git + QA audits (2026-09-15). No external probes.

| Finding ID | Sev | Object | Fix file | Source? | Committed? | Deployed? | Live verify | Order |
|---|---|---|---|---|---|---|---|---|
| DB-SIGNUP-ROLE-INJECTION | critical | handle_new_user | fix_signup_...sql | YES (untracked) | NO | NO (QA live accepts) | signUp super_admin fails | FIRST |
| DB-USERS-DIRECT-MODIFY | critical | users.table | 202609150002...sql | YES (tracked) | YES (4a06acc) | UNKNOWN (QA=0 vs commit=applied) | pg_trigger + UPDATE raise | 2 |
| DB-CAMP-VERIFICATION-SELF | high | blood_camps.verified | 202609150008...sql | YES (tracked) | YES | UNKNOWN | organizer verify fails | 2 |
| DB-CAMP-INSERT-ROLE | high | blood_camps INSERT | 202609150007...sql | YES (tracked) | YES | UNKNOWN | donor insert fails | 2 |
| PLEDGE-PII-ANON | high | CertificatePage | DRAFT_01...sql | YES (untracked) + src M | NO + src fixed | SOURCE FIXED; deploy DRAFT | RPC works | 3 |
| PLEDGE-EMAIL-SPAM | critical | send-pledge-cert/index.ts | Source rewritten | YES (M) | NO (not committed) | SOURCE FIXED; deploy fn | old iface rejected | 3 |
| PLEDGE-TOKEN-RACE | high | pledge token | DRAFT_02 + fixes | YES (untracked) | NO | DRAFTS EXIST | replay fails; dup generic | 3 |
| AUTH-ROUTE-CLIENT-ONLY | high | ProtectedRoute.jsx | None (doc only) | Unchanged | N/A | N/A | redirect correct | 0 |
| NEEDS-VALIDATION | — | All drafts | All 10 + fixes | Most untracked / tracked contradictory | — | UNVERIFIED | owner DB check | Final |

=== READ-ONLY CONCLUSIONS ===
1. LIVE DB VULNERABLE (QA 2026-09-15 direct DB): users (0 triggers), signup (privileged accepted), camps (0 triggers), pledge (deployment unverified).
2. FIXED IN SOURCE ONLY: CertificatePage (.rpc), edge fn (rewritten), drafts present (002/007/008 tracked; fix_signup/DRAFT_01/DRAFT_02 untracked).
3. DEPLOYED: NONE CONFIRMED — contradiction between commit 4a06acc (002/007/008 applied) and QA audit (live unprotected). Resolve with live Supabase check.
4. REMAINS: fix_signup (first), 002+007+008 (parallel), pledge SQL + deploy, live verification.
5. SAFEST ORDER: backup DB → fix_signup → 001 → 002 → 007+008 → pledge SQL (order: 03/05→02→04→01) → deploy edge/front → dummy test → verify pg_trigger + test flows → resolve needs-validation.

NOTE: No modifications made. No DB changed. No commit. No endpoint probed. Audit artifacts (.security-audit/run-1/findings.json, REPORT.md, NEEDS-VALIDATION.md, architecture.md) were primary source. ProtectedRoute.jsx unchanged — document as UX-only, not security control. Contradiction (tracked migrations + commit claim vs QA live DB empty) is the critical open item requiring owner's Supabase inspection.
