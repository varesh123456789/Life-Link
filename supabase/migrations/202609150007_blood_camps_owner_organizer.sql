-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 7/10
-- BLOOD CAMPS: Enforce organizer-only creation + ownership
-- Addresses: CAMP-1 (no real organizer), CAMP-2 (donor/requester create)
-- ============================================================
-- Schema checks:
--   * users.role CHECK must allow 'organizer' (apply 202609150001 first)
--   * blood_camps has organizer_id → users(id) FK
--   * Existing organizer users/records must be reported, NOT rewritten
-- ============================================================

-- 1. Report any existing camp where organizer is not an actual organizer user
DO $$
DECLARE
  v_count INT;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.blood_camps bc
  LEFT JOIN public.users u ON u.id = bc.organizer_id AND u.role = 'organizer'
  WHERE u.id IS NULL AND bc.organizer_id IS NOT NULL;
  IF v_count > 0 THEN
    RAISE NOTICE 'EXISTING CAMP ORGANIZER MISMATCH: % camp(s) have organizer_id that is NOT an organizer role user. These must be manually reviewed.', v_count;
  END IF;
END $$;

-- 2. Drop old camp policies (vulnerable) and replace with hardened set
DO $$
DECLARE
  p RECORD;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'blood_camps'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.blood_camps', p.policyname);
  END LOOP;
END $$;

-- INSERT: organizer-only; organizer_id must equal auth.uid()
CREATE POLICY camps_organizer_insert ON public.blood_camps FOR INSERT
  TO authenticated
  WITH CHECK (
    get_my_role() = 'organizer'
    AND organizer_id = auth.uid()
  );

-- SELECT: organizer owns it, or public verified upcoming camps
CREATE POLICY camps_organizer_select ON public.blood_camps FOR SELECT
  TO authenticated
  USING (
    organizer_id = auth.uid()
    OR (verified = true AND status = 'upcoming')
  );

-- UPDATE: owner organizer only (organizer_id immutability enforced by trigger in 202609150010)
CREATE POLICY camps_organizer_update ON public.blood_camps FOR UPDATE
  TO authenticated
  USING (organizer_id = auth.uid())
  WITH CHECK (organizer_id = auth.uid());

-- DELETE: owner organizer
CREATE POLICY camps_organizer_delete ON public.blood_camps FOR DELETE
  TO authenticated
  USING (organizer_id = auth.uid());

-- Super-admin full access
CREATE POLICY camps_super_admin_all ON public.blood_camps FOR ALL
  TO authenticated
  USING (get_my_role() = 'super_admin');