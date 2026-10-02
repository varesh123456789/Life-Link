-- ============================================================
-- REMEDIATION — PLEDGE-01 (CRITICAL) — MINIMUM SAFE FIX
-- Root cause: "public_read_certificate" (line 41 create_pledges_table)
-- allowed ANY user to SELECT ALL rows + ALL columns (email exposed).
-- Fix: drop unrestricted policy; revoke direct SELECT; provide
-- SECURITY DEFINER RPC (get_certificate_by_number) returning ONLY
-- safe fields: certificate_number, full_name, city, pledged_at.
-- Direct SELECT revoked prevents anonymous enumeration.
-- Insert preserved (public pledge creation is intended).
-- ============================================================

-- Drop unrestricted SELECT
DROP POLICY IF EXISTS "public_read_certificate" ON public.pledges;

-- Create safe SELECT policy that allows only verified/explicit access
-- (application uses RPC for public verification; direct SELECT reserved)
CREATE POLICY "public_read_certificate_safe" ON public.pledges
  FOR SELECT
  USING (false);  -- direct SELECT blocked; use RPC for safe lookup

-- Revoke direct table SELECT from anon/authenticated
REVOKE SELECT ON public.pledges FROM anon;
REVOKE SELECT ON public.pledges FROM authenticated;

-- SECURITY DEFINER RPC: only safe fields, no auth required for lookup
CREATE OR REPLACE FUNCTION public.get_certificate_by_number(p_cert_number text)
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
  SELECT
    p.certificate_number,
    p.full_name,
    p.city,
    p.pledged_at
  FROM public.pledges p
  WHERE p.certificate_number = p_cert_number;
$$;

-- Grant EXECUTE on safe RPC to anon/authenticated (public verification)
GRANT EXECUTE ON FUNCTION public.get_certificate_by_number(text) TO anon;
GRANT EXECUTE ON FUNCTION public.get_certificate_by_number(text) TO authenticated;
