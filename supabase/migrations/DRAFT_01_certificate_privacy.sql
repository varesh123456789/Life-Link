-- ============================================================
-- PLEDGE SECURITY REMEDIATION — Migration 1/4
-- FIX CRITICAL: Replace anonymous SELECT policy with secure RPC
-- ============================================================
-- DRAFT ONLY — NOT APPLIED TO SUPABASE
--
-- Issue: Current policy "public_read_certificate" allows:
--   SELECT * FROM pledges USING (true)
-- This exposes ALL rows and ALL columns to anonymous users:
--   email, mobile_number, date_of_birth, gender, address, etc.
--
-- Fix: Revoke direct SELECT, provide SECURITY DEFINER RPC instead.
--
-- The RPC returns ONLY safe fields:
--   - certificate_number
--   - full_name
--   - city
--   - pledged_at
-- ============================================================

-- Step 1: Drop the vulnerable SELECT policy
DROP POLICY IF EXISTS "public_read_certificate" ON public.pledges;

-- Step 2: Revoke direct SELECT from anonymous users
REVOKE SELECT ON public.pledges FROM anon;
REVOKE SELECT ON public.pledges FROM authenticated;

-- Step 3: Create SECURITY DEFINER RPC for safe certificate lookup
CREATE OR REPLACE FUNCTION public.get_certificate_by_number(
  cert_number text
)
RETURNS TABLE(
  certificate_number text,
  full_name text,
  city text,
  pledged_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  -- Only return safe public fields
  -- Query is parameterized, preventing SQL injection
  SELECT
    certificate_number,
    full_name,
    city,
    pledged_at
  FROM public.pledges
  WHERE certificate_number = cert_number
  LIMIT 1;
$$;

-- Step 4: Grant EXECUTE permission to anon and authenticated
GRANT EXECUTE ON FUNCTION public.get_certificate_by_number(text) TO anon;
GRANT EXECUTE ON FUNCTION public.get_certificate_by_number(text) TO authenticated;

-- Step 5: Add helpful comment
COMMENT ON FUNCTION public.get_certificate_by_number(text) IS
  'Public certificate lookup. Returns only safe fields: full_name, city, certificate_number, pledged_at. Never exposes email, phone, DOB, or address.';

-- ============================================================
-- VERIFICATION QUERIES (for testing after applying):
-- ============================================================
-- Test 1: Anonymous user can lookup certificate by number
--   SELECT * FROM get_certificate_by_number('LL-PLEDGE-000001');
--   Expected: Returns 1 row with 4 safe fields
--
-- Test 2: Anonymous user CANNOT query pledges table directly
--   SELECT * FROM pledges;
--   Expected: ERROR: permission denied for table pledges
--
-- Test 3: Invalid certificate number returns empty result
--   SELECT * FROM get_certificate_by_number('INVALID');
--   Expected: 0 rows
--
-- Test 4: SQL injection attempt fails safely
--   SELECT * FROM get_certificate_by_number('LL-PLEDGE-000001'' OR 1=1--');
--   Expected: 0 rows (parameterized query prevents injection)
-- ============================================================
