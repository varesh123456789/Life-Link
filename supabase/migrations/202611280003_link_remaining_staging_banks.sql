-- =============================================================================
-- Migration: 202611280003_link_remaining_staging_banks.sql
-- Purpose:
--   1. Upsert the 24 active stock-reporting blood centers present in
--      public.blood_stock_import_staging that were absent from public.blood_banks
--      (newly reporting / uncatalogued centers across 14 states).
--   2. Upgrade public._rebuild_stock_bank_mapping_internal() with:
--        - Exact normalized name matching prioritized before phone matching,
--          with multi-branch disambiguation (city/district in address + split phone)
--          and cross-city phone-steal prevention.
--        - Comma/slash/whitespace multi-phone splitting (excluding dummy numbers
--          like 0000000000 / 9999999999 / 1234567890).
--        - Full-name prefix before stripped core-name matching (preserving BSU vs
--          licensed Blood Bank separation, e.g. IRCS Repalle vs Bsu Ircs Repalle).
--        - Deterministic primary selection across staging duplicate hashes so
--          all 4,749 distinct physical staging facilities map 1:1 without
--          double-counting duplicate staging bank_ids.
--   3. Refresh public.stock_bank_mapping immediately and verify invariants.
-- =============================================================================

BEGIN;

SET LOCAL statement_timeout = '180s';

WITH missing_staging AS (
  SELECT
    s.bank_id,
    MAX(s.bank_name) AS raw_name,
    MAX(s.address) AS raw_address,
    MAX(s.state) AS raw_state,
    MAX(NULLIF(NULLIF(trim(COALESCE(s.phone, '')), '-'), '')) AS raw_phone,
    MAX(NULLIF(NULLIF(trim(COALESCE(s.email, '')), '-'), '')) AS raw_email,
    MAX(s.category) AS raw_category
  FROM public.blood_stock_import_staging s
  WHERE s.bank_id IN (
    'bank_77014cbe954c62a4', -- MediPulse Blood Centre, Kadapa (AP)
    'bank_4c30c5b16a18651a', -- Government General Hospital, Ongole (AP)
    'bank_03275f399b3b1054', -- Aashirwad blood centre Saraipali (CG)
    'bank_7b7f0ce591ebbdb0', -- Ujjwal Blood Center, Jagdalpur (CG)
    'bank_ee279826f3c05e7d', -- National Blood Centre, Hisar (HR)
    'bank_119de77d6079b58e', -- Regional Hospital Solan (HP)
    'bank_c8d83c580115f5c5', -- CHIKKABALLAPURA BLOOD CENTRE (KA)
    'bank_eb3ccedab69b34c0', -- Malabar Institute Of Medical Sciences Ltd, Areekode (KL)
    'bank_45803f726a02e59a', -- MALABAR INSTITUTE OF MEDICAL SCIENCES LTD, Cherkala (KL)
    'bank_569a649513ad5ed1', -- SUYOG HOSPITAL PANCHORE HEALTHCARE BLOOD, Indore (MP)
    'bank_a36718d486e35c2c', -- Blood Line Charitable Blood Centre, Thane (MH)
    'bank_40d385ec7efda7f8', -- Samarpan Blood Centre Ghatkopar East Mumbai (MH)
    'bank_ebd5fc5fc4357faf', -- Shri Swami Samarth Blood Centre, Jalna (MH)
    'bank_f6ac212878fad4a8', -- Blood Centre District Hospital Serchhip (MZ)
    'bank_a58aef5b0fe4ef88', -- Odisha Blood Centre Bmc, Bhubaneswar (OD)
    'bank_c8db42e4ee93a1b9', -- Odisha Blood Centre Kendujhar (OD)
    'bank_4655444230321373', -- Odisha Blood Centre, Sub-Division Hospital, Titilagarh (OD)
    'bank_926ef4e9f5dc0895', -- Mata Kaulan Ji Mission Hospital Blood Centre, Amritsar (PB)
    'bank_1640a670ba042330', -- Shree Shyam Blood Centre Run By Shree Shyam Nursing Home, Phalodi (RJ)
    'bank_d740548b740cce8c', -- RAINBOW BLOOD CENTRE MANAPPARAI (TN)
    'bank_418995ab7f1400bb', -- Sri Suryaputhra Blood Centre, Hyderabad (TG)
    'bank_37b80694485a78d0', -- Blood Centre District Hospital, Bulandshahr (UP)
    'bank_d2220df1b2a22da0', -- Jeevandan Charitable Blood Center, Moradabad (UP)
    'bank_5acac7617b6279f3'  -- Pushpanjali Charitable Blood Center, Basti (UP)
  )
  GROUP BY s.bank_id
)
INSERT INTO public.blood_banks (
  source_id,
  name,
  address,
  city,
  district,
  state,
  pincode,
  phone,
  email,
  category,
  facility_type,
  component_enabled,
  verified,
  source,
  availability_status,
  availability_source_text
)
SELECT
  m.bank_id AS source_id,
  trim(m.raw_name) AS name,
  NULLIF(trim(m.raw_address), '') AS address,
  CASE
    WHEN m.bank_id = 'bank_77014cbe954c62a4' THEN 'Kadapa'
    WHEN m.bank_id = 'bank_4c30c5b16a18651a' THEN 'Ongole'
    WHEN m.bank_id = 'bank_03275f399b3b1054' THEN 'Saraipali'
    WHEN m.bank_id = 'bank_7b7f0ce591ebbdb0' THEN 'Jagdalpur'
    WHEN m.bank_id = 'bank_45803f726a02e59a' THEN 'Cherkala'
    WHEN m.bank_id = 'bank_40d385ec7efda7f8' THEN 'Ghatkopar'
    WHEN m.bank_id = 'bank_37b80694485a78d0' THEN 'Bulandshahr'
    WHEN m.bank_id = 'bank_d2220df1b2a22da0' THEN 'Moradabad'
    WHEN m.bank_id = 'bank_c8d83c580115f5c5' THEN 'Chikkaballapura'
    WHEN m.bank_id = 'bank_d740548b740cce8c' THEN 'Manapparai'
    ELSE NULLIF(trim(split_part(reverse(split_part(reverse(m.raw_address), ',', 3)), ',', 1)), '')
  END AS city,
  NULLIF(trim(split_part(reverse(split_part(reverse(m.raw_address), ',', 2)), ',', 1)), '') AS district,
  trim(m.raw_state) AS state,
  (regexp_match(COALESCE(m.raw_address, ''), '\m([1-9][0-9]{5})\M'))[1] AS pincode,
  CASE
    WHEN m.bank_id = 'bank_ebd5fc5fc4357faf' AND m.raw_phone = '98227584419850314561'
      THEN '9822758441, 9850314561'
    ELSE m.raw_phone
  END AS phone,
  m.raw_email AS email,
  CASE
    WHEN COALESCE(m.raw_category, '') ILIKE 'gov%' THEN 'Govt.'
    WHEN COALESCE(m.raw_category, '') ILIKE 'charit%' THEN 'Charitable/Vol'
    WHEN COALESCE(m.raw_category, '') ILIKE 'red%' THEN 'Red Cross'
    WHEN COALESCE(m.raw_category, '') <> '' THEN trim(m.raw_category)
    ELSE 'Private'
  END AS category,
  CASE
    WHEN m.raw_name ~* '\mbsu\M' THEN 'BSU'
    ELSE 'Blood Bank'
  END AS facility_type,
  true AS component_enabled,
  true AS verified,
  'eraktkosh_live_stock' AS source,
  'reporting' AS availability_status,
  'Synced from e-RaktKosh live stock feed' AS availability_source_text
FROM missing_staging m
ON CONFLICT (source_id) DO NOTHING;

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
    CREATE TEMP TABLE _candidate_mapping (
        source_bank_id text NOT NULL,
        blood_bank_id uuid NOT NULL,
        match_method text NOT NULL,
        match_confidence text NOT NULL
    ) ON COMMIT DROP;

    WITH
    stop_words AS MATERIALIZED (
      SELECT unnest(ARRAY[
        'blood','bank','centre','center','hospital','charitable','medical','college',
        'district','general','trust','society','indian','cross','memorial','voluntary',
        'institute','foundation','unit','care','shri','sree','sri','bsu','chc','sdh',
        'dhh','rh','ms','ltd','pvt','and','of','the','run','by','goverment','government',
        'govt','managed','assoc','research','sciences','health','services'
      ]) AS w
    ),
    norm_staging AS MATERIALIZED (
      SELECT
        s.bank_id,
        MAX(s.bank_name) AS raw_name,
        MAX(s.phone) AS raw_phone,
        lower(COALESCE(MAX(s.address), '')) AS addr_low,
        ' ' || lower(regexp_replace(COALESCE(MAX(s.address), ''), '[^a-zA-Z0-9]+', ' ', 'g')) || ' ' AS addr_padded,
        COUNT(*) AS row_count,
        COALESCE(SUM(s.stock_count), 0) AS total_stock,
        (MAX(s.bank_name) ~* '\mbsu\M') AS is_bsu,
        CASE
          WHEN lower(trim(MAX(s.state))) IN ('dadra and nagar haveli', 'daman and diu', 'dadra & nagar haveli', 'dadra and nagar haveli and daman and diu')
            THEN 'dadra and nagar haveli and daman and diu'
          ELSE lower(trim(MAX(s.state)))
        END AS state_norm,
        lower(trim(regexp_replace(MAX(s.bank_name), '[^a-zA-Z0-9]+', ' ', 'g'))) AS name_norm,
        trim(regexp_replace(
          regexp_replace(lower(trim(MAX(s.bank_name))), '\m(blood\s*(bank|centre|center)|bsu)\M', ' ', 'gi'),
          '[^a-z0-9]+', ' ', 'g'
        )) AS core_norm,
        ARRAY(
          SELECT DISTINCT tok FROM unnest(regexp_split_to_array(lower(MAX(s.bank_name)), '[^a-z0-9]+')) tok
          WHERE length(tok) >= 3 AND tok NOT IN (SELECT w FROM stop_words)
        ) AS sig_words
      FROM public.blood_stock_import_staging s
      WHERE s.bank_id IS NOT NULL AND trim(s.bank_id) <> ''
      GROUP BY s.bank_id
    ),
    norm_banks AS MATERIALIZED (
      SELECT
        bb.id AS blood_bank_id,
        bb.source_id,
        lower(trim(COALESCE(bb.city, ''))) AS city_low,
        lower(trim(COALESCE(bb.district, ''))) AS dist_low,
        ' ' || lower(trim(regexp_replace(COALESCE(bb.city, ''), '[^a-zA-Z0-9]+', ' ', 'g'))) || ' ' AS city_padded,
        ' ' || lower(trim(regexp_replace(COALESCE(bb.district, ''), '[^a-zA-Z0-9]+', ' ', 'g'))) || ' ' AS dist_padded,
        bb.phone AS raw_phone,
        (bb.name ~* '\mbsu\M') AS is_bsu,
        CASE
          WHEN lower(trim(bb.state)) IN ('dadra and nagar haveli', 'daman and diu', 'dadra & nagar haveli', 'dadra and nagar haveli and daman and diu')
            THEN 'dadra and nagar haveli and daman and diu'
          ELSE lower(trim(bb.state))
        END AS state_norm,
        lower(trim(regexp_replace(bb.name, '[^a-zA-Z0-9]+', ' ', 'g'))) AS name_norm,
        trim(regexp_replace(
          regexp_replace(lower(trim(bb.name)), '\m(blood\s*(bank|centre|center)|bsu)\M', ' ', 'gi'),
          '[^a-z0-9]+', ' ', 'g'
        )) AS core_norm,
        ARRAY(
          SELECT DISTINCT tok FROM unnest(regexp_split_to_array(lower(bb.name), '[^a-z0-9]+')) tok
          WHERE length(tok) >= 3 AND tok NOT IN (SELECT w FROM stop_words)
        ) AS sig_words
      FROM public.blood_banks bb
    ),
    st_phones AS MATERIALIZED (
      SELECT DISTINCT
        s.bank_id,
        regexp_replace(tok, '[^0-9]', '', 'g') AS d,
        right(regexp_replace(tok, '[^0-9]', '', 'g'), 10) AS p10
      FROM norm_staging s,
      LATERAL regexp_split_to_table(COALESCE(s.raw_phone, ''), '[,/;\s|]+') AS tok
      WHERE length(regexp_replace(tok, '[^0-9]', '', 'g')) >= 8
        AND regexp_replace(tok, '[^0-9]', '', 'g') !~ '^(.)\1+$'
        AND right(regexp_replace(tok, '[^0-9]', '', 'g'), 10) NOT IN ('1234567890', '9876543210')
    ),
    bb_phones AS MATERIALIZED (
      SELECT DISTINCT
        b.blood_bank_id,
        regexp_replace(tok, '[^0-9]', '', 'g') AS d,
        right(regexp_replace(tok, '[^0-9]', '', 'g'), 10) AS p10
      FROM norm_banks b,
      LATERAL regexp_split_to_table(COALESCE(b.raw_phone, ''), '[,/;\s|]+') AS tok
      WHERE length(regexp_replace(tok, '[^0-9]', '', 'g')) >= 8
        AND regexp_replace(tok, '[^0-9]', '', 'g') !~ '^(.)\1+$'
        AND right(regexp_replace(tok, '[^0-9]', '', 'g'), 10) NOT IN ('1234567890', '9876543210')
    ),
    phone_pairs AS MATERIALIZED (
      SELECT DISTINCT
        sp.bank_id,
        bp.blood_bank_id,
        (
          (length(b.city_low) >= 4 AND position(b.city_low IN s.addr_low) > 0)
          OR (length(b.dist_low) >= 4 AND position(b.dist_low IN s.addr_low) > 0)
          OR (length(b.city_padded) = 5 AND position(b.city_padded IN s.addr_padded) > 0)
          OR (length(b.dist_padded) = 5 AND position(b.dist_padded IN s.addr_padded) > 0)
        ) AS city_ok,
        (s.sig_words && b.sig_words) AS has_word_overlap
      FROM st_phones sp
      JOIN bb_phones bp ON (sp.p10 = bp.p10 OR sp.d = bp.d)
      JOIN norm_staging s ON s.bank_id = sp.bank_id
      JOIN norm_banks b ON b.blood_bank_id = bp.blood_bank_id
      WHERE s.state_norm = b.state_norm
    ),
    t1_source AS MATERIALIZED (
      SELECT s.bank_id, b.blood_bank_id
      FROM norm_staging s
      JOIN norm_banks b
        ON s.bank_id = b.source_id
       AND s.state_norm = b.state_norm
    ),
    phone_word_bank_ids AS MATERIALIZED (
      SELECT bank_id, blood_bank_id FROM phone_pairs WHERE has_word_overlap
    ),
    name_exact_cands AS MATERIALIZED (
      SELECT
        s.bank_id,
        b.blood_bank_id,
        (
          (length(b.city_low) >= 4 AND position(b.city_low IN s.addr_low) > 0)
          OR (length(b.dist_low) >= 4 AND position(b.dist_low IN s.addr_low) > 0)
          OR (length(b.city_padded) = 5 AND position(b.city_padded IN s.addr_padded) > 0)
          OR (length(b.dist_padded) = 5 AND position(b.dist_padded IN s.addr_padded) > 0)
        ) AS city_ok,
        (pp_self.bank_id IS NOT NULL) AS has_phone,
        (COALESCE(trim(b.raw_phone), '') NOT IN ('', '-')) AS bb_has_phone,
        s.row_count,
        s.total_stock
      FROM norm_staging s
      JOIN norm_banks b
        ON s.state_norm = b.state_norm
       AND s.name_norm <> ''
       AND s.name_norm = b.name_norm
      LEFT JOIN phone_pairs pp_self
        ON pp_self.bank_id = s.bank_id AND pp_self.blood_bank_id = b.blood_bank_id
      WHERE s.bank_id NOT IN (SELECT bank_id FROM t1_source)
        AND b.blood_bank_id NOT IN (SELECT blood_bank_id FROM t1_source)
        AND (
          pp_self.bank_id IS NOT NULL
          OR NOT EXISTS (
            SELECT 1 FROM phone_word_bank_ids pw
            WHERE pw.bank_id = s.bank_id AND pw.blood_bank_id <> b.blood_bank_id
          )
        )
    ),
    t2a_name_unique AS MATERIALIZED (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT bank_id, blood_bank_id,
               count(*) OVER (PARTITION BY bank_id) AS c1,
               count(*) OVER (PARTITION BY blood_bank_id) AS c2
        FROM name_exact_cands
      ) q
      WHERE c1 = 1 AND c2 = 1
    ),
    t2b_best AS MATERIALIZED (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT
          bank_id,
          blood_bank_id,
          row_number() OVER (
            PARTITION BY bank_id
            ORDER BY city_ok DESC, has_phone DESC, bb_has_phone DESC, blood_bank_id ASC
          ) AS r_src,
          row_number() OVER (
            PARTITION BY blood_bank_id
            ORDER BY city_ok DESC, has_phone DESC, bb_has_phone DESC, row_count DESC, total_stock DESC, bank_id ASC
          ) AS r_bb
        FROM name_exact_cands
        WHERE bank_id NOT IN (SELECT bank_id FROM t2a_name_unique)
          AND blood_bank_id NOT IN (SELECT blood_bank_id FROM t2a_name_unique)
          AND (city_ok OR has_phone)
      ) x
      WHERE r_src = 1 AND r_bb = 1
    ),
    t3_raw AS (
      SELECT
        pp.bank_id,
        pp.blood_bank_id,
        (CASE WHEN pp.city_ok THEN 1 ELSE 0 END) AS city_ok,
        (SELECT count(*) FROM unnest(s.sig_words) w WHERE w = ANY(b.sig_words)) AS word_overlap,
        s.row_count,
        s.total_stock
      FROM phone_pairs pp
      JOIN norm_staging s ON s.bank_id = pp.bank_id
      JOIN norm_banks b ON b.blood_bank_id = pp.blood_bank_id
      WHERE pp.bank_id NOT IN (
        SELECT bank_id FROM t1_source UNION SELECT bank_id FROM t2a_name_unique UNION SELECT bank_id FROM t2b_best
      )
      AND pp.blood_bank_id NOT IN (
        SELECT blood_bank_id FROM t1_source UNION SELECT blood_bank_id FROM t2a_name_unique UNION SELECT blood_bank_id FROM t2b_best
      )
      AND (pp.city_ok OR pp.has_word_overlap)
    ),
    t3_phone_best AS MATERIALIZED (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT *,
          row_number() OVER (PARTITION BY bank_id ORDER BY city_ok DESC, word_overlap DESC, blood_bank_id ASC) AS r_src,
          row_number() OVER (PARTITION BY blood_bank_id ORDER BY city_ok DESC, word_overlap DESC, row_count DESC, total_stock DESC, bank_id ASC) AS r_bb
        FROM t3_raw
      ) q
      WHERE r_src = 1 AND r_bb = 1
    ),
    rem_s AS MATERIALIZED (
      SELECT * FROM norm_staging
      WHERE bank_id NOT IN (
        SELECT bank_id FROM t1_source UNION SELECT bank_id FROM t2a_name_unique UNION SELECT bank_id FROM t2b_best UNION SELECT bank_id FROM t3_phone_best
      )
    ),
    rem_b AS MATERIALIZED (
      SELECT * FROM norm_banks
      WHERE blood_bank_id NOT IN (
        SELECT blood_bank_id FROM t1_source UNION SELECT blood_bank_id FROM t2a_name_unique UNION SELECT blood_bank_id FROM t2b_best UNION SELECT blood_bank_id FROM t3_phone_best
      )
    ),
    t4_raw AS MATERIALIZED (
      SELECT DISTINCT
        s.bank_id,
        b.blood_bank_id,
        (
          (CASE WHEN (length(b.city_low) >= 4 AND position(b.city_low IN s.addr_low) > 0)
                  OR (length(b.dist_low) >= 4 AND position(b.dist_low IN s.addr_low) > 0)
                  OR (length(b.city_padded) = 5 AND position(b.city_padded IN s.addr_padded) > 0)
                  OR (length(b.dist_padded) = 5 AND position(b.dist_padded IN s.addr_padded) > 0)
                THEN 1 ELSE 0 END)
        ) AS city_ok,
        (SELECT count(*) FROM unnest(s.sig_words) w WHERE w = ANY(b.sig_words)) AS word_overlap,
        (length(s.name_norm) >= 10 AND (b.name_norm LIKE s.name_norm || ' %' OR s.name_norm LIKE b.name_norm || ' %')) AS is_name_prefix,
        (b.core_norm = s.core_norm AND length(s.core_norm) >= 6 AND s.is_bsu = b.is_bsu) AS exact_core_same_type,
        (b.core_norm = s.core_norm AND length(s.core_norm) >= 6) AS exact_core_any,
        (length(s.core_norm) >= 10 AND (b.core_norm LIKE s.core_norm || ' %' OR s.core_norm LIKE b.core_norm || ' %')) AS is_core_prefix,
        (s.is_bsu = b.is_bsu) AS same_type,
        s.row_count,
        s.total_stock
      FROM rem_s s
      JOIN rem_b b
        ON s.state_norm = b.state_norm
       AND (
         (length(s.name_norm) >= 10 AND (b.name_norm LIKE s.name_norm || ' %' OR s.name_norm LIKE b.name_norm || ' %'))
         OR (b.core_norm = s.core_norm AND length(s.core_norm) >= 6)
         OR (length(s.core_norm) >= 10 AND (b.core_norm LIKE s.core_norm || ' %' OR s.core_norm LIKE b.core_norm || ' %'))
         OR (
           left(s.core_norm, 2) = left(b.core_norm, 2)
           AND length(s.core_norm) >= 5 AND length(b.core_norm) >= 5
           AND ((length(b.city_low) >= 4 AND position(b.city_low IN s.addr_low) > 0)
                OR (length(b.dist_low) >= 4 AND position(b.dist_low IN s.addr_low) > 0))
           AND (s.sig_words && b.sig_words)
         )
       )
    ),
    t4a_name_prefix AS MATERIALIZED (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT *,
          row_number() OVER (PARTITION BY bank_id ORDER BY same_type DESC, city_ok DESC, word_overlap DESC, blood_bank_id ASC) AS r_src,
          row_number() OVER (PARTITION BY blood_bank_id ORDER BY same_type DESC, city_ok DESC, word_overlap DESC, row_count DESC, total_stock DESC, bank_id ASC) AS r_bb,
          count(*) OVER (PARTITION BY bank_id) AS c1,
          count(*) OVER (PARTITION BY blood_bank_id) AS c2
        FROM t4_raw
        WHERE is_name_prefix
      ) q
      WHERE r_src = 1 AND r_bb = 1
        AND (city_ok = 1 OR (c1 = 1 AND c2 = 1))
    ),
    t4b_fallback AS MATERIALIZED (
      SELECT bank_id, blood_bank_id
      FROM (
        SELECT *,
          row_number() OVER (
            PARTITION BY bank_id
            ORDER BY exact_core_same_type DESC, same_type DESC, is_core_prefix DESC, exact_core_any DESC, city_ok DESC, word_overlap DESC, blood_bank_id ASC
          ) AS r_src,
          row_number() OVER (
            PARTITION BY blood_bank_id
            ORDER BY exact_core_same_type DESC, same_type DESC, is_core_prefix DESC, exact_core_any DESC, city_ok DESC, word_overlap DESC, row_count DESC, total_stock DESC, bank_id ASC
          ) AS r_bb,
          count(*) OVER (PARTITION BY bank_id) AS c1,
          count(*) OVER (PARTITION BY blood_bank_id) AS c2
        FROM t4_raw
        WHERE (exact_core_same_type OR exact_core_any OR is_core_prefix OR (city_ok = 1 AND word_overlap >= 1))
          AND bank_id NOT IN (SELECT bank_id FROM t4a_name_prefix)
          AND blood_bank_id NOT IN (SELECT blood_bank_id FROM t4a_name_prefix)
      ) q
      WHERE r_src = 1 AND r_bb = 1
        AND (city_ok = 1 OR (c1 = 1 AND c2 = 1))
    )
    INSERT INTO _candidate_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
    SELECT bank_id, blood_bank_id, 'source_id_exact', 'high' FROM t1_source
    UNION ALL
    SELECT bank_id, blood_bank_id, 'name_state_unique', 'high_fallback' FROM t2a_name_unique
    UNION ALL
    SELECT bank_id, blood_bank_id, 'name_city_phone', 'high' FROM t2b_best
    UNION ALL
    SELECT bank_id, blood_bank_id, 'phone_state_unique', 'high' FROM t3_phone_best
    UNION ALL
    SELECT bank_id, blood_bank_id, 'prefix_state_unique', 'high_fallback' FROM t4a_name_prefix
    UNION ALL
    SELECT bank_id, blood_bank_id, 'prefix_core_city', 'high_fallback' FROM t4b_fallback;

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

SELECT public._rebuild_stock_bank_mapping_internal() AS rebuilt_mapped_banks;

COMMIT;
