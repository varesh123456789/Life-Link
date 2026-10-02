-- Fix for camp registration to allow both donors and requesters

DROP POLICY IF EXISTS "camp_registration_insert" ON public.camp_registrations;

-- INSERT: donors and requesters, self-registration, valid camp
CREATE POLICY camp_registration_insert ON public.camp_registrations FOR INSERT
  TO authenticated
  WITH CHECK (
    donor_id = auth.uid()
    AND get_my_role() IN ('donor', 'requester')
    AND EXISTS (
      SELECT 1 FROM public.blood_camps bc
      WHERE bc.id = camp_id
        AND bc.verified = true
        AND bc.status = 'upcoming'
        AND bc.date >= current_date
    )
  );
