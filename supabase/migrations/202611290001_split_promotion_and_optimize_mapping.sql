-- =============================================================================
-- Migration: 202611290001_split_promotion_and_optimize_mapping.sql
-- Purpose:
--   1. Decouple _rebuild_stock_bank_mapping_internal() from promote_staging_buffer()
--      so the atomic staging swap completes well within the API gateway timeout
--      (~60s) and releases its ACCESS EXCLUSIVE lock immediately.
--   2. Set transaction-local lock_timeout = '30000' (30s) in promote_staging_buffer()
--      and refresh_stock_bank_mapping() to prevent spurious 55P03 lock timeouts
--      from brief concurrent read queries.
--   3. Materialize _norm_staging and _norm_banks as indexed TEMP TABLEs inside
--      _rebuild_stock_bank_mapping_internal() so blood_stock_import_staging
--      (360k+ rows) is scanned once instead of 4 times.
-- =============================================================================

BEGIN;

SET LOCAL statement_timeout = '180s';

CREATE OR REPLACE FUNCTION public._rebuild_stock_bank_mapping_internal()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_total integer;
    v_dup_src integer;
    v_dup_bb integer;
BEGIN
    -- Materialize distinct normalized staging banks once (avoids 4x 360k-row scans)
    CREATE TEMP TABLE _norm_staging (
        bank_id text NOT NULL,
        state_norm text NOT NULL,
        name_norm text NOT NULL,
        digits text NOT NULL
    ) ON COMMIT DROP;

    INSERT INTO _norm_staging (bank_id, state_norm, name_norm, digits)
    SELECT DISTINCT
        s.bank_id,
        CASE
            WHEN lower(trim(s.state)) IN (
                'dadra and nagar haveli',
                'daman and diu',
                'dadra & nagar haveli',
                'dadra and nagar haveli and daman and diu'
            ) THEN 'dadra and nagar haveli and daman and diu'
            ELSE lower(trim(s.state))
        END AS state_norm,
        lower(trim(regexp_replace(s.bank_name, '[^a-zA-Z0-9]+', ' ', 'g'))) AS name_norm,
        regexp_replace(COALESCE(s.phone, ''), '[^0-9]', '', 'g') AS digits
    FROM public.blood_stock_import_staging s
    WHERE s.bank_id IS NOT NULL AND trim(s.bank_id) <> '';

    CREATE INDEX ON _norm_staging (state_norm);
    CREATE INDEX ON _norm_staging (bank_id);

    CREATE TEMP TABLE _norm_banks (
        blood_bank_id uuid NOT NULL,
        source_id text,
        state_norm text NOT NULL,
        name_norm text NOT NULL,
        digits text NOT NULL
    ) ON COMMIT DROP;

    INSERT INTO _norm_banks (blood_bank_id, source_id, state_norm, name_norm, digits)
    SELECT
        bb.id AS blood_bank_id,
        bb.source_id,
        CASE
            WHEN lower(trim(bb.state)) IN (
                'dadra and nagar haveli',
                'daman and diu',
                'dadra & nagar haveli',
                'dadra and nagar haveli and daman and diu'
            ) THEN 'dadra and nagar haveli and daman and diu'
            ELSE lower(trim(bb.state))
        END AS state_norm,
        lower(trim(regexp_replace(bb.name, '[^a-zA-Z0-9]+', ' ', 'g'))) AS name_norm,
        regexp_replace(COALESCE(bb.phone, ''), '[^0-9]', '', 'g') AS digits
    FROM public.blood_banks bb;

    CREATE INDEX ON _norm_banks (state_norm);
    CREATE INDEX ON _norm_banks (source_id);

    CREATE TEMP TABLE _candidate_mapping (
        source_bank_id text NOT NULL,
        blood_bank_id uuid NOT NULL,
        match_method text NOT NULL,
        match_confidence text NOT NULL
    ) ON COMMIT DROP;

    WITH
    t1_source AS (
      SELECT DISTINCT s.bank_id, b.blood_bank_id
      FROM _norm_staging s
      JOIN _norm_banks b
        ON s.bank_id = b.source_id
       AND s.state_norm = b.state_norm
    ),
    t2_phone_raw AS (
      SELECT DISTINCT s.bank_id, b.blood_bank_id
      FROM _norm_staging s
      JOIN _norm_banks b
        ON s.state_norm = b.state_norm
       AND (
         (length(s.digits) >= 6 AND s.digits = b.digits)
         OR (length(s.digits) >= 10 AND length(b.digits) >= 10 AND right(s.digits, 10) = right(b.digits, 10))
       )
      WHERE s.bank_id NOT IN (SELECT bank_id FROM t1_source)
        AND b.blood_bank_id NOT IN (SELECT blood_bank_id FROM t1_source)
    ),
    t2_phone_unique AS (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT bank_id, blood_bank_id,
               count(*) OVER (PARTITION BY bank_id) AS c1,
               count(*) OVER (PARTITION BY blood_bank_id) AS c2
        FROM t2_phone_raw
      ) q
      WHERE c1 = 1 AND c2 = 1
    ),
    t3_name_raw AS (
      SELECT DISTINCT s.bank_id, b.blood_bank_id
      FROM _norm_staging s
      JOIN _norm_banks b
        ON s.state_norm = b.state_norm
       AND s.name_norm <> ''
       AND s.name_norm = b.name_norm
      WHERE s.bank_id NOT IN (SELECT bank_id FROM t1_source UNION SELECT bank_id FROM t2_phone_unique)
        AND b.blood_bank_id NOT IN (SELECT blood_bank_id FROM t1_source UNION SELECT blood_bank_id FROM t2_phone_unique)
    ),
    t3_name_unique AS (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT bank_id, blood_bank_id,
               count(*) OVER (PARTITION BY bank_id) AS c1,
               count(*) OVER (PARTITION BY blood_bank_id) AS c2
        FROM t3_name_raw
      ) q
      WHERE c1 = 1 AND c2 = 1
    ),
    t4_prefix_raw AS (
      SELECT DISTINCT s.bank_id, b.blood_bank_id
      FROM _norm_staging s
      JOIN _norm_banks b
        ON s.state_norm = b.state_norm
       AND length(s.name_norm) >= 10
       AND (b.name_norm LIKE s.name_norm || ' %' OR s.name_norm LIKE b.name_norm || ' %')
      WHERE s.bank_id NOT IN (
        SELECT bank_id FROM t1_source
        UNION SELECT bank_id FROM t2_phone_unique
        UNION SELECT bank_id FROM t3_name_unique
      )
      AND b.blood_bank_id NOT IN (
        SELECT blood_bank_id FROM t1_source
        UNION SELECT blood_bank_id FROM t2_phone_unique
        UNION SELECT blood_bank_id FROM t3_name_unique
      )
    ),
    t4_prefix_unique AS (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT bank_id, blood_bank_id,
               count(*) OVER (PARTITION BY bank_id) AS c1,
               count(*) OVER (PARTITION BY blood_bank_id) AS c2
        FROM t4_prefix_raw
      ) q
      WHERE c1 = 1 AND c2 = 1
    )
    INSERT INTO _candidate_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
    SELECT bank_id, blood_bank_id, 'source_id_exact', 'high' FROM t1_source
    UNION ALL
    SELECT bank_id, blood_bank_id, 'phone_state_unique', 'high' FROM t2_phone_unique
    UNION ALL
    SELECT bank_id, blood_bank_id, 'name_state_unique', 'high_fallback' FROM t3_name_unique
    UNION ALL
    SELECT bank_id, blood_bank_id, 'prefix_state_unique', 'high_fallback' FROM t4_prefix_unique;

    SELECT count(*) INTO v_total FROM _candidate_mapping;
    IF v_total < 3500 THEN
        RAISE EXCEPTION 'Safety check failed: Candidate mapping count % below 3,500', v_total;
    END IF;

    SELECT count(*) INTO v_dup_src
    FROM (SELECT source_bank_id FROM _candidate_mapping GROUP BY source_bank_id HAVING count(*) > 1) t;
    IF v_dup_src > 0 THEN
        RAISE EXCEPTION 'Safety check failed: % duplicate source_bank_id entries', v_dup_src;
    END IF;

    SELECT count(*) INTO v_dup_bb
    FROM (SELECT blood_bank_id FROM _candidate_mapping GROUP BY blood_bank_id HAVING count(*) > 1) t;
    IF v_dup_bb > 0 THEN
        RAISE EXCEPTION 'Safety check failed: % duplicate blood_bank_id entries', v_dup_bb;
    END IF;

    TRUNCATE TABLE public.stock_bank_mapping;

    INSERT INTO public.stock_bank_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
    SELECT source_bank_id, blood_bank_id, match_method, match_confidence
    FROM _candidate_mapping;

    RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public._rebuild_stock_bank_mapping_internal() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.refresh_stock_bank_mapping()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
SET statement_timeout = '180s'
AS $$
DECLARE
    v_caller_role text;
    v_mapped integer;
BEGIN
    PERFORM set_config('statement_timeout', '180000', true);
    PERFORM set_config('lock_timeout', '30000', true);

    v_caller_role := auth.role();
    IF v_caller_role IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Access denied: refresh_stock_bank_mapping requires service_role privilege (caller role: %)', COALESCE(v_caller_role, 'none');
    END IF;

    v_mapped := public._rebuild_stock_bank_mapping_internal();
    RETURN jsonb_build_object(
        'status', 'SUCCESS',
        'mapped_banks', v_mapped,
        'refreshed_at', now()
    );
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_stock_bank_mapping() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_stock_bank_mapping() TO service_role;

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
    PERFORM set_config('statement_timeout', '180000', true);
    PERFORM set_config('lock_timeout', '30000', true);

    v_caller_role := auth.role();
    IF v_caller_role IS DISTINCT FROM 'service_role' THEN
        RAISE EXCEPTION 'Access denied: promote_staging_buffer requires service_role privilege (caller role: %)', COALESCE(v_caller_role, 'none');
    END IF;

    v_effective_min := GREATEST(COALESCE(min_expected_rows, 75000), 75000);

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

    SELECT count(*) INTO v_buffer_count FROM public.blood_stock_staging_buffer;

    IF v_buffer_count < v_effective_min THEN
        RAISE EXCEPTION 'Buffer validation failed: buffer contains % rows, below required minimum floor of % rows. Live staging table unchanged.',
            v_buffer_count, v_effective_min;
    END IF;

    TRUNCATE TABLE public.blood_stock_import_staging;

    INSERT INTO public.blood_stock_import_staging (
        bank_id, state, bank_name, address, phone, email,
        category, bank_type, component, blood_group, blood_group_canonical,
        stock_count, last_updated, scraped_at
    )
    SELECT
        bank_id, state, bank_name, address, phone, email,
        category, bank_type, component, blood_group, blood_group_canonical,
        stock_count, last_updated, scraped_at
    FROM public.blood_stock_staging_buffer;

    SELECT count(*) INTO v_promoted_count FROM public.blood_stock_import_staging;
    IF v_promoted_count <> v_buffer_count THEN
        RAISE EXCEPTION 'Promotion integrity breach: buffer had % rows but live staging received % rows. Rolling back transaction.',
            v_buffer_count, v_promoted_count;
    END IF;

    TRUNCATE TABLE public.blood_stock_staging_buffer;

    RETURN jsonb_build_object(
        'status', 'SUCCESS',
        'promoted_rows', v_promoted_count,
        'min_required_rows', v_effective_min,
        'promoted_at', now()
    );
END;
$$;

REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_staging_buffer(integer) TO service_role;

COMMIT;
