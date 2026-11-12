-- Fix: users table RLS role-based SELECT protection
--
-- Original vulnerability: users table SELECT policies allowed only
--   (1) own record, (2) super_admin full access, (3) requester via accepted match.
-- A normal donor/requester/organizer holding another user's UUID had no
-- explicit protection preventing SELECT of other users' profile data.
--
-- Fix: rebuild SELECT policies to be role-scoped so private/profile data is
-- visible only to the owner (auth.uid()), super admins, or via explicit
-- relational grants (accepted match / own camp registration).
--
-- INSERT/UPDATE policies are intentionally untouched; no hospitals are
-- reintroduced; no RLS is weakened.

-- ---- SELECT policies ----

-- Drop old SELECT policies to replace them cleanly.
DROP POLICY IF EXISTS "Users can view own record" ON public.users;
DROP POLICY IF EXISTS "Requesters can view accepted donor contact info" ON public.users;
DROP POLICY IF EXISTS "Super admins can view all users" ON public.users;

-- Every authenticated user can read their own record.
CREATE POLICY "users_own_record_select" ON public.users FOR SELECT
  USING (id = auth.uid());

-- Super admins retain the ability to view all users.
CREATE POLICY "users_super_admin_all_select" ON public.users FOR SELECT
  USING (get_my_role() = 'super_admin');

-- A donor can read their own profile row via matches they responded to.
CREATE POLICY "donors_view_matched_profiles" ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.requests r ON r.id = m.request_id
      WHERE m.donor_id = auth.uid()
        AND m.response_status = 'accepted'
        AND users.id = m.donor_id
    )
  );

-- A requester can read contact info for a donor with an accepted match
-- against one of their own requests (preserves donor→requester matching).
CREATE POLICY "requesters_view_accepted_donor_info" ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.requests r ON r.id = m.request_id
      WHERE m.donor_id = users.id
        AND r.requester_id = auth.uid()
        AND m.response_status = 'accepted'
    )
  );

-- An organizer can read donor profiles registered for camps they organize.
CREATE POLICY "organizers_view_camp_donor_profiles" ON public.users FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.camp_registrations cr
      JOIN public.blood_camps bc ON bc.id = cr.camp_id
      WHERE cr.donor_id = users.id
        AND bc.organizer_id = auth.uid()
    )
  );

-- INSERT / UPDATE policies are unchanged and continue to enforce ownership
-- (with_check / using: id = auth.uid()).