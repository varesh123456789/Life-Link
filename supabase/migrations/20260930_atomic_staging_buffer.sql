-- Migration: 20260930_atomic_staging_buffer.sql
-- Description: Create persistent shadow staging buffer, atomic promotion RPC with 75,000 row floor,
--              schema-drift safety validation, restrict buffer to service_role only, and
--              remove insecure legacy anon DELETE on live staging.

BEGIN;

-- 1. Create the persistent shadow buffer table matching the live blood_stock_import_staging schema exactly
CREATE TABLE IF NOT EXISTS public.blood_stock_staging_buffer (
    bank_id text,
    state text,
    bank_name text,
    address text,
    phone text,
    email text,
    category text,
    bank_type text,
    component text,
    blood_group text,
    blood_group_canonical text,
    stock_count integer,
    last_updated timestamp with time zone,
    scraped_at timestamp with time zone
);

-- Comment for table documentation
COMMENT ON TABLE public.blood_stock_staging_buffer IS 
'Persistent staging buffer for wholesale National Blood Registry stock imports. Populated by backend scraper, validated, then atomically promoted to blood_stock_import_staging.';

-- 2. Schema Drift Safety Assertion (Migration Gate)
-- Ensure blood_stock_staging_buffer columns, data types, and nullability match blood_stock_import_staging exactly.
-- If any discrepancy exists between the live staging table and buffer, fail loudly and abort migration.
DO $$
DECLARE
    v_diff_count integer;
    v_diff_details text;
BEGIN
    WITH live_cols AS (
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'blood_stock_import_staging'
    ),
    buffer_cols AS (
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'blood_stock_staging_buffer'
    ),
    diffs AS (
        SELECT 
            COALESCE(l.column_name, b.column_name) AS col,
            l.data_type AS live_type, b.data_type AS buf_type,
            l.is_nullable AS live_null, b.is_nullable AS buf_null
        FROM live_cols l
        FULL OUTER JOIN buffer_cols b ON l.column_name = b.column_name
        WHERE l.column_name IS NULL 
           OR b.column_name IS NULL 
           OR l.data_type <> b.data_type 
           OR l.is_nullable <> b.is_nullable
    )
    SELECT count(*), string_agg(col || ' (live: ' || COALESCE(live_type, 'MISSING') || '/' || COALESCE(live_null, 'NA') || ', buf: ' || COALESCE(buf_type, 'MISSING') || '/' || COALESCE(buf_null, 'NA') || ')', '; ')
    INTO v_diff_count, v_diff_details
    FROM diffs;

    IF v_diff_count > 0 THEN
        RAISE EXCEPTION 'CRITICAL: Schema drift detected between blood_stock_import_staging and blood_stock_staging_buffer: %', v_diff_details;
    END IF;
END $$;

-- 3. Enable Row Level Security on the buffer table
ALTER TABLE public.blood_stock_staging_buffer ENABLE ROW LEVEL SECURITY;

-- 4. Strict RLS policy: ZERO policies for anon or authenticated roles.
-- In PostgreSQL / Supabase, enabling RLS with no policies denies all access to anon and authenticated.
-- Only service_role (which bypasses RLS) can access blood_stock_staging_buffer.
-- Explicitly revoke all permissions from public, anon, and authenticated for defense-in-depth:
REVOKE ALL ON TABLE public.blood_stock_staging_buffer FROM PUBLIC;
REVOKE ALL ON TABLE public.blood_stock_staging_buffer FROM anon;
REVOKE ALL ON TABLE public.blood_stock_staging_buffer FROM authenticated;
GRANT ALL ON TABLE public.blood_stock_staging_buffer TO service_role;

-- 5. Clean up insecure legacy policies on live table: blood_stock_import_staging
-- Audit confirmed that the frontend only performs read-only SELECT queries on blood_stock_import_staging.
-- Remove any legacy DELETE or INSERT policies for anon/authenticated roles.
DROP POLICY IF EXISTS "Enable delete for anon" ON public.blood_stock_import_staging;
DROP POLICY IF EXISTS "Allow anon delete" ON public.blood_stock_import_staging;
DROP POLICY IF EXISTS "Enable insert for anon" ON public.blood_stock_import_staging;
DROP POLICY IF EXISTS "Allow anon insert" ON public.blood_stock_import_staging;
DROP POLICY IF EXISTS "Enable update for anon" ON public.blood_stock_import_staging;
DROP POLICY IF EXISTS "Allow anon update" ON public.blood_stock_import_staging;

-- Ensure public read-only SELECT is explicitly maintained
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE schemaname = 'public' 
          AND tablename = 'blood_stock_import_staging' 
          AND cmd = 'SELECT'
    ) THEN
        CREATE POLICY "Allow public read-only select" 
        ON public.blood_stock_import_staging 
        FOR SELECT 
        TO anon, authenticated 
        USING (true);
    END IF;
END $$;

-- 6. Create atomic promotion function: promote_staging_buffer
-- Requirements:
-- - Callable ONLY by service_role
-- - Non-bypassable absolute floor of 75,000 rows
-- - Runtime schema drift check
-- - Atomic transaction: TRUNCATE live staging, INSERT buffer rows, TRUNCATE buffer
-- - Automatic rollback on failure
CREATE OR REPLACE FUNCTION public.promote_staging_buffer(min_expected_rows integer DEFAULT 75000)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
SET statement_timeout = '180s'
AS $$
DECLARE
    v_buffer_count integer;
    v_promoted_count integer;
    v_effective_min integer;
    v_caller_role text;
BEGIN
    -- Ensure transaction-local statement timeout
    PERFORM set_config('statement_timeout', '180000', true);

    -- Check caller role: strictly service_role only
    -- auth.role() returns the JWT role in Supabase PostgREST environment
    v_caller_role := auth.role();
    IF v_caller_role IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Access denied: promote_staging_buffer requires service_role privilege (caller role: %)', COALESCE(v_caller_role, 'none');
    END IF;

    -- Non-bypassable safety floor: caller cannot supply < 75,000 or NULL to lower the floor
    v_effective_min := GREATEST(COALESCE(min_expected_rows, 75000), 75000);

    -- Runtime Schema Drift Safety Check: Verify schema symmetry before altering live table
    IF EXISTS (
        SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'blood_stock_import_staging'
        EXCEPT
        SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'blood_stock_staging_buffer'
    ) OR EXISTS (
        SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'blood_stock_staging_buffer'
        EXCEPT
        SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'blood_stock_import_staging'
    ) THEN
        RAISE EXCEPTION 'Schema drift detected: column definition mismatch between blood_stock_staging_buffer and blood_stock_import_staging. Aborting promotion.';
    END IF;

    -- 1. Count rows in the staging buffer
    SELECT count(*) INTO v_buffer_count FROM public.blood_stock_staging_buffer;

    -- 2. Reject immediately if buffer row count is below safety floor
    IF v_buffer_count < v_effective_min THEN
        RAISE EXCEPTION 'Buffer validation failed: buffer contains % rows, below required minimum floor of % rows. Live staging table unchanged.',
            v_buffer_count, v_effective_min;
    END IF;

    -- 3. Atomically truncate the live staging table
    TRUNCATE TABLE public.blood_stock_import_staging;

    -- 4. Insert all rows from the buffer into live staging
    INSERT INTO public.blood_stock_import_staging (
        bank_id,
        state,
        bank_name,
        address,
        phone,
        email,
        category,
        bank_type,
        component,
        blood_group,
        blood_group_canonical,
        stock_count,
        last_updated,
        scraped_at
    )
    SELECT
        bank_id,
        state,
        bank_name,
        address,
        phone,
        email,
        category,
        bank_type,
        component,
        blood_group,
        blood_group_canonical,
        stock_count,
        last_updated,
        scraped_at
    FROM public.blood_stock_staging_buffer;

    -- 5. Verify insertion count matches buffer count
    SELECT count(*) INTO v_promoted_count FROM public.blood_stock_import_staging;
    IF v_promoted_count <> v_buffer_count THEN
        RAISE EXCEPTION 'Promotion integrity breach: buffer had % rows but live staging received % rows. Rolling back transaction.',
            v_buffer_count, v_promoted_count;
    END IF;

    -- 6. Clear buffer after verified promotion
    TRUNCATE TABLE public.blood_stock_staging_buffer;

    -- 7. Return detailed audit record
    RETURN jsonb_build_object(
        'status', 'SUCCESS',
        'promoted_rows', v_promoted_count,
        'min_required_rows', v_effective_min,
        'promoted_at', now()
    );
END;
$$;

-- Function security: Revoke from public, anon, authenticated; Grant only to service_role
REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM anon;
REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.promote_staging_buffer(integer) TO service_role;

COMMIT;
