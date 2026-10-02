# FINDINGS-DETAIL.md — LifeLink Security Audit (run-1)

Confirmed findings (with source trace, dummy principal/resource, bounded reproduction, smallest fix):

- **CRIT-DB-SIGNUP** (critical): `supabase/migrations/fix_signup_role_and_profile_injection.sql` (draft). Reproduce: `supabase.auth.signUp({options:{data:{role:'super_admin'}}})` — with current live DB, creates super_admin. Fix: apply draft migration; restrict trigger.
- **CRIT-DB-UPDATE** (critical): `supabase/migrations/202609150002_users_protect_system_columns.sql`. Reproduce: `supabase.from('users').update({role:'super_admin'}).eq('id',auth.uid())`. Fix: trigger.
- **HIGH-DB-CAMP-VERIFY** (high): `supabase/migrations/202609150008_camp_verification_super_admin.sql`. Fix: trigger.
- **HIGH-DB-CAMP-INSERT** (high): `supabase/migrations/202609150007_blood_camps_owner_organizer.sql`. Fix: RLS policy.
- **HIGH-PLEDGE-PII** (high): Source changed (`CertificatePage.jsx` uses `.rpc('get_certificate_by_number')`); deploy `DRAFT_01_certificate_privacy.sql`.
- **CRIT-PLEDGE-EMAIL** (critical): Source changed (`send-pledge-certificate/index.ts` rewritten); deploy rebuilt edge function.
- **HIGH-PLEDGE-TOKEN** (high): Source changed (`DRAFT_02_pledge_security_FINAL.sql`, `DRAFT_fix_edge_function_security.sql`, `DRAFT_fix_certificate_enumeration_CONSOLIDATED.sql`); apply drafts.

Needs validation: live DB deployment status of all drafts (see NEEDS-VALIDATION.md).
