RECONCILIATION -- Security Audit run-1 vs Live DB 2026-09-29 READ-ONLY
Contradiction DOCUMENTED: 4a06acc claims applied; live DB (pg_trigger users=FK only, handle_new_user all 4 roles, camps open) = NOT applied. Not hidden.

FINDING | SOURCE | FIX | LIVE | EVIDENCE | CLASS | NEXT
CRIT-SIGNUP|findings DB-SIGNUP|fix_signup_role|CONFIRMED VULNERABLE (4 roles)|pg_proc source+git untracked|Confirmed/not-deploy|Apply; verify dummy signUp->requester
CRIT-UPDATE|findings DB-USERS-MODIFY|202609150002|CONFIRMED (0 sec trig)|pg_trigger only FK; RLS no col|Confirmed/not-deploy|Apply; verify UPDATE raises
AUTH-ROUTE|findings AUTH-ROUTE|Doc+DB (not route)|CONFIRMED (depends 1/3)|ProtectedRoute unchanged|Confirmed/2nd|Deploy DB first
HIGH-CAMP-VERIFY|findings DB-CAMP-VERIFY|202609150008|CONFIRMED (only FK)|pg_trigger blood_camps open|Confirmed/not-deploy|Apply; verify organizer blocked
HIGH-CAMP-INSERT|findings DB-CAMP-INSERT|202609150007|CONFIRMED (organizer_id only)|pg_policy USING only|Confirmed/not-deploy|Apply; verify non-organizer blocked
CRIT-PLEDGE-EMAIL|findings EMAIL-SPAM|Rebuild index.ts token-only|SOURCE FIXED--LIVE UNVERIFIED|Source rebuilt; NEEDS-VALIDATION L5|Needs-valid|Confirm deployed rebuilt; deploy if old
HIGH-PLEDGE-PII|findings PII-ANON|DRAFT_01 RPC + Cert .rpc()|SOURCE FIXED--LIVE UNVERIFIED|CertPage .rpc(); DRAFT untracked|Needs-valid|Verify RPC; apply if missing
HIGH-PLEDGE-TOKEN|findings TOKEN-RACE|DRAFT_02 atomic+dup+UUID|SOURCE FIXED--LIVE UNVERIFIED|email_token present; replay audit|Needs-valid|Apply drafts; verify atomic+generic dup
NEEDS-VALIDATION(meta)|findings NEEDS-VALIDATION|Apply 10+ drafts+edge|NOT RESOLVED--CONTRADICTION|git untracked; pg_trigger empty|Needs-valid|Do NOT assume deployed from 4a06acc
Safe deploy order (verified state, not commit): 1 users 2 camps 3 pledge 4 edge 5 frontend 6 doc. Verification SQL in file.
Attribution: audit=Varesh Dongre (CLAUDE.md); artifact=Claude Code read-only. No mutations. If commit: author owner no AI trailer (CLAUDE.md); PR desc ends robot note (session instr). Contradiction not hidden.
