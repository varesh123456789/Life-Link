-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 1/10
-- ROLE MODEL CLEANUP: Remove stale hospital_admin, enforce 4 roles
-- ============================================================
-- Context:
--   Current CHECK constraint allows: donor, requester, hospital_admin, super_admin
--   Architecture only supports: donor, requester, organizer, super_admin
--   Two existing hospital_admin users exist (must be reported, NOT auto-converted)
-- ============================================================

-- 1. Report stale hospital_admin users (they already exist, do not auto-convert)
DO $$
DECLARE
  v_count INT;
BEGIN
  SELECT count(*) INTO v_count FROM public.users WHERE role = 'hospital_admin';
  IF v_count > 0 THEN
    RAISE NOTICE 'EXISTING STALE ROLE: % user(s) have role=hospital_admin. These must be manually reviewed and reassigned by a super_admin. They are NOT auto-converted.', v_count;
  END IF;
END $$;

-- 2. Replace CHECK constraint to allow exactly the 4 valid roles
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role = ANY (ARRAY['donor'::text, 'requester'::text, 'organizer'::text, 'super_admin'::text]));

-- 3. Add organizer column default (not required but clarifies intent)
COMMENT ON COLUMN public.users.role IS 'Valid roles: donor, requester, organizer, super_admin. hospital_admin is removed.';