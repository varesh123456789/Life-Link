# NEEDS-VALIDATION.md — LifeLink Audit (run-1)

**Lead:** Drafted security migrations may not be applied to live database.
**Evidence:** `QA_SUPER_ADMIN_SECURITY_AUDIT.md` Appendix B (line 486-491); git status shows untracked `DRAFT_01_certificate_privacy.sql`, `DRAFT_02_pledge_security_FINAL.sql`, multiple `fix_*`. Prior audit (2026-09-15) confirmed live DB had zero triggers, open role injection, open user-update, open camp-verify.

**Safe owner-observed checks (no live probes required):**
1. Supabase Dashboard / CLI: `SELECT * FROM pg_trigger WHERE tgrelid IN ('users'::regclass,'blood_camps'::regclass)` — should show 3+ triggers; if empty, migrations not applied.
2. `supabase.auth.signUp` with `options.data.role='super_admin'` — should fail / fall back to requester.
3. `UPDATE users SET role='super_admin' WHERE id=auth.uid()` — should raise exception.
4. Organizer attempting `UPDATE blood_camps SET verified=true` — should raise.
5. Verify `supabase/functions/send-pledge-certificate/index.ts` deployed = rewritten version (token-only interface, server-side email/name).

**Local bound (if Supabase CLI installed):** `supabase db reset` with all migrations applied; use dummy accounts to test all 5 above.
