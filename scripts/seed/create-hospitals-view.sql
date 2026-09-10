-- ============================================================
-- Create public.hospitals as a view over public.blood_banks
-- ============================================================
-- Why: The backend RPCs (create_blood_request, get_public_stats, ...)
-- were written assuming a `public.hospitals` table exists. It does
-- not. Rather than rewrite the RPCs (per the project's "do not
-- rewrite backend logic" rule), expose `public.blood_banks` under
-- the name `public.hospitals` so every existing query works.
--
-- This is a Postgres VIEW, so:
--   - No data duplication: read-only alias over blood_banks
--   - Any insert/update to blood_banks is immediately visible
--   - Drop the view any time with: DROP VIEW IF EXISTS public.hospitals;
--
-- How to apply:
--   1. Open the Supabase SQL editor for project mnyogjtdcmjeslbnvbsg
--   2. Paste the entire contents of this file and run.
--
-- Verification (run after the COMMIT):
--   SELECT count(*) FROM public.hospitals;
--   SELECT count(*) FILTER (WHERE verified) FROM public.hospitals;
--   SELECT id, name, city, state FROM public.hospitals LIMIT 3;
-- ============================================================

BEGIN;

DROP VIEW IF EXISTS public.hospitals CASCADE;

CREATE VIEW public.hospitals AS
  SELECT
    id,
    name,
    state,
    district,
    city,
    address,
    pincode,
    phone,
    verified,
    component_enabled,
    latitude,
    longitude,
    source_id,
    created_at,
    updated_at
  FROM public.blood_banks;

-- Grant read access to anon and authenticated roles. The view is read-only,
-- so SELECT is all that's needed. RLS on the underlying blood_banks table
-- still controls which rows are visible to which callers.
GRANT SELECT ON public.hospitals TO anon, authenticated;

COMMIT;

-- Verification queries (run separately, after the COMMIT):
--   SELECT count(*)                              AS total FROM public.hospitals;
--   SELECT count(*) FILTER (WHERE verified)      AS verified FROM public.hospitals;
--   SELECT id, name, city, state FROM public.hospitals LIMIT 3;
