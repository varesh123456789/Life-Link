-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 9/10
-- CAMP REGISTRATION: Enforce valid registration conditions
-- Addresses: CAMP-4 (register for cancelled/unverified camps)
-- ============================================================
-- Requirements:
--   * auth.uid() = donor_id
--   * donor has donor role
--   * camp exists, verified, status = upcoming, date not passed
--   * no duplicate registration (existing UNIQUE(camp_id, donor_id) is kept)
-- ============================================================

DROP POLICY IF EXISTS "Donors register themselves" ON public.camp_registrations;
DROP POLICY IF EXISTS "Donors view own registrations" ON public.camp_registrations;
DROP POLICY IF EXISTS "Organizers view own camp registrations" ON public.camp_registrations;
DROP POLICY IF EXISTS "Super admins view all registrations" ON public.camp_registrations;
DROP POLICY IF EXISTS "Organizers update attendance for own camps" ON public.camp_registrations;
DROP POLICY IF EXISTS "Super admins update all registrations" ON public.camp_registrations;

-- INSERT: only donors, self-registration, valid camp
CREATE POLICY camp_registration_insert ON public.camp_registrations FOR INSERT
  TO authenticated
  WITH CHECK (
    donor_id = auth.uid()
    AND get_my_role() = 'donor'
    AND EXISTS (
      SELECT 1 FROM public.blood_camps bc
      WHERE bc.id = camp_id
        AND bc.verified = true
        AND bc.status = 'upcoming'
        AND bc.date >= current_date
    )
  );

-- SELECT: donor owns it, or organizer of camp, or super_admin
CREATE POLICY camp_registration_select ON public.camp_registrations FOR SELECT
  TO authenticated
  USING (
    donor_id = auth.uid()
    OR is_camp_organizer(camp_id)
    OR get_my_role() = 'super_admin'
  );

-- Attendance update: only organizer of that camp, or super_admin
CREATE POLICY camp_registration_attendance_update ON public.camp_registrations FOR UPDATE
  TO authenticated
  USING (is_camp_organizer(camp_id))
  WITH CHECK (is_camp_organizer(camp_id));

CREATE POLICY camp_registration_superadmin_all ON public.camp_registrations FOR ALL
  TO authenticated
  USING (get_my_role() = 'super_admin')
  WITH CHECK (get_my_role() = 'super_admin');