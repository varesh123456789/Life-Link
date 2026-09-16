-- ============================================================
-- SECURITY REMEDIATION — Security Definer EXECUTE Grants
-- Applied: 2026-09-17 (live Supabase mnyogjtdcmjeslbnvbsg)
-- Purpose: revoke unnecessary anon/authenticated EXECUTE on 
-- internal / server-side SECURITY DEFINER functions.
-- Preserves: PUBLIC RPCs (create_pledge, get_certificate_by_number,
-- get_public_stats); trigger/event functions (handle_new_user,
-- rls_auto_enable); service_role access.
-- No function bodies changed; SECURITY DEFINER retained.
-- ============================================================

REVOKE EXECUTE ON FUNCTION public.create_blood_request FROM anon;
REVOKE EXECUTE ON FUNCTION public.donor_has_match_for_request FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_my_role FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_camp_organizer FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_donation_outcome FROM anon;
REVOKE EXECUTE ON FUNCTION public.request_belongs_to_me FROM anon;
REVOKE EXECUTE ON FUNCTION public.respond_to_match FROM anon;
REVOKE EXECUTE ON FUNCTION public.run_matching FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.validate_email_token FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable FROM anon, public;
