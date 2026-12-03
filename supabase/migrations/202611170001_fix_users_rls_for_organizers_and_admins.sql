-- Migration: Allow camp organizers and super admins to view registered donor profiles
-- Fixes: Organizers seeing "Unknown" for all camp attendees due to RLS on public.users

DROP POLICY IF EXISTS "users_select_camp_organizer" ON public.users;
DROP POLICY IF EXISTS "users_select_super_admin" ON public.users;

-- Allow camp organizers to view users registered for their camps
CREATE POLICY "users_select_camp_organizer" ON public.users
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.camp_registrations cr
      JOIN public.blood_camps bc ON bc.id = cr.camp_id
      WHERE cr.donor_id = public.users.id
        AND bc.organizer_id = auth.uid()
    )
  );

-- Allow super admins to view all users
CREATE POLICY "users_select_super_admin" ON public.users
  FOR SELECT
  TO authenticated
  USING (public.get_my_role() = 'super_admin');

-- Performance Optimization: Index public.blood_stock_import_staging on bank_id
-- Fixes: Statement timeout (HTTP 500) during sequential scan of 364,000+ staging rows
CREATE INDEX IF NOT EXISTS idx_blood_stock_staging_bank_id
  ON public.blood_stock_import_staging(bank_id);

CREATE INDEX IF NOT EXISTS idx_blood_stock_staging_lookup
  ON public.blood_stock_import_staging(bank_id, component, blood_group_canonical);
