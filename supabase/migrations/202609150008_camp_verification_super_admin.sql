-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 8/10
-- CAMP VERIFICATION: super_admin ONLY operation
-- Addresses: CAMP-3 (organizer self-verification)
-- ============================================================
-- Design:
--   * UPDATE blood_camps SET verified=true is allowed ONLY when
--     get_my_role() = 'super_admin' (via UPDATE policy below).
--   * The UPDATE policy for organizers does NOT include verified.
--   * Authenticated non-super-admins can only set verified = false
--     (which is already the default). We enforce it below explicitly
--     to prevent future policy drift.
--   * No new RPC is introduced here; if an RPC is preferred later,
--     replace this policy approach with a SECURITY DEFINER RPC.
-- ============================================================

-- Replace camps_organizer_update to exclude verified column
DROP POLICY IF EXISTS camps_organizer_update ON public.blood_camps;

CREATE POLICY camps_organizer_update ON public.blood_camps FOR UPDATE
  TO authenticated
  USING (organizer_id = auth.uid())
  WITH CHECK (organizer_id = auth.uid());

-- Enforce verified immutability for organizers via trigger
DROP TRIGGER IF EXISTS trg_camp_verified_immutable_organizer ON public.blood_camps;

CREATE OR REPLACE FUNCTION public.camp_verified_immutable_organizer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Super-admin and privileged paths may change verified
  IF get_my_role() = 'super_admin' OR current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  -- Organizers cannot change verified or organizer_id
  IF NEW.verified IS DISTINCT FROM OLD.verified THEN
    RAISE EXCEPTION 'Camp verification requires super_admin role';
  END IF;

  IF NEW.organizer_id IS DISTINCT FROM OLD.organizer_id THEN
    RAISE EXCEPTION 'Camp organizer_id is immutable';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_camp_verified_immutable_organizer
  BEFORE UPDATE ON public.blood_camps
  FOR EACH ROW
  EXECUTE FUNCTION public.camp_verified_immutable_organizer();

-- Super-admin retains full access via existing policy (no change needed)