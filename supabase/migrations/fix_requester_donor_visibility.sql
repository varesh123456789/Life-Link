-- ============================================================
-- SECURITY FIX — LOW-6: requester visibility of donor profiles
-- requires an ACCEPTED match
-- ============================================================
-- Vulnerability:
--   donor_profiles policy "Requesters can view matched donor profiles"
--   tested only that a match existed between the caller's request and
--   the donor:
--     EXISTS (matches m JOIN requests r ON r.id=m.request_id
--             WHERE m.donor_id = donor_profiles.user_id
--               AND r.requester_id = auth.uid())
--   with NO response_status filter. Because run_matching auto-creates up
--   to 5 matches the moment a request is created, a requester could read
--   full private donor profiles (date_of_birth, reliability_score,
--   last_donation_date, availability) for donors who never accepted —
--   before any consent. (The equivalent user-level policy
--   "requesters_view_accepted_donor_info" already required
--   response_status='accepted', so this policy was inconsistent.)
--
-- Fix strategy: tighten the policy to require response_status = 'accepted'.
-- Visibility is strictly NARROWED (never broadened).
--
-- NON-DESTRUCTIVE: policies only; no data rewritten.
-- ============================================================

DROP POLICY IF EXISTS "Requesters can view matched donor profiles" ON public.donor_profiles;

CREATE POLICY "Requesters can view matched donor profiles" ON public.donor_profiles
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.requests r ON r.id = m.request_id
      WHERE m.donor_id = donor_profiles.user_id
        AND r.requester_id = auth.uid()
        AND m.response_status = 'accepted'
    )
  );

-- ============================================================
-- Notes:
--   * RequesterDashboardPage fetches donor_profiles only for donors it
--     already knows are accepted (it filters matches by
--     response_status === 'accepted' before querying), so the reliability
--     badges keep working.
--   * The donor's own SELECT ("Donors can view own profile") is
--     untouched — donors still see their own profile.
--   * Trigger-based column protection (fix_donor_profile_protected_fields.sql)
--     is independent of this policy but should be applied alongside it.
-- ============================================================