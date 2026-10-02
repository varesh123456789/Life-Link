-- =============================================================================
-- Migration / SQL Procedure: 20261001_repair_stock_bank_mapping.sql
-- Description: Rebuild public.stock_bank_mapping from live staging using
--              final_mapping_inspection.cte logic with strict bijective safety.
-- Pre-requisite: Snapshot confirmed at docs/snapshots/stock_bank_mapping_snapshot_20261001.json
-- =============================================================================

BEGIN;

-- Enforce statement timeout
SET LOCAL statement_timeout = '120s';

-- 1. Create temporary table holding the verified deterministic candidate mapping
CREATE TEMP TABLE _candidate_mapping (
    source_bank_id text NOT NULL,
    blood_bank_id uuid NOT NULL,
    match_method text NOT NULL,
    match_confidence text NOT NULL
) ON COMMIT DROP;

-- 2. Populate candidate mappings using exact CTE logic
WITH
phone_candidates AS (
  SELECT DISTINCT s.bank_id, bb.id AS blood_bank_id
  FROM public.blood_stock_import_staging s
  JOIN public.blood_banks bb
    ON lower(regexp_replace(s.phone, '[^0-9]', '', 'g')) = lower(regexp_replace(bb.phone, '[^0-9]', '', 'g'))
    AND s.state = bb.state
  WHERE s.phone IS NOT NULL AND trim(s.phone) <> ''
    AND length(regexp_replace(s.phone, '[^0-9]', '', 'g')) >= 6
),
phone_unique AS (
  SELECT bank_id, blood_bank_id
  FROM (
    SELECT bank_id, blood_bank_id,
           count(*) OVER (PARTITION BY bank_id) AS cnt_bank,
           count(*) OVER (PARTITION BY blood_bank_id) AS cnt_bb
    FROM phone_candidates
  ) t
  WHERE cnt_bank = 1 AND cnt_bb = 1
),
source_phone_matched AS (
  SELECT bank_id FROM phone_unique
),
claimed_by_phone AS (
  SELECT blood_bank_id FROM phone_unique
),
source_needs_name AS (
  SELECT DISTINCT s.bank_id
  FROM public.blood_stock_import_staging s
  WHERE s.bank_id NOT IN (SELECT bank_id FROM source_phone_matched)
),
name_candidates AS (
  SELECT DISTINCT s.bank_id, bb.id AS blood_bank_id
  FROM public.blood_stock_import_staging s
  JOIN public.blood_banks bb
    ON lower(trim(s.bank_name)) = lower(trim(bb.name))
    AND s.state = bb.state
  WHERE s.bank_id IN (SELECT bank_id FROM source_needs_name)
    AND bb.id NOT IN (SELECT blood_bank_id FROM claimed_by_phone)
),
name_unique AS (
  SELECT bank_id, blood_bank_id
  FROM (
    SELECT bank_id, blood_bank_id,
           count(*) OVER (PARTITION BY bank_id) AS cnt_bank,
           count(*) OVER (PARTITION BY blood_bank_id) AS cnt_bb
    FROM name_candidates
  ) t
  WHERE cnt_bank = 1 AND cnt_bb = 1
)
INSERT INTO _candidate_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
SELECT bank_id, blood_bank_id, 'phone_state_unique', 'high'
FROM phone_unique
UNION ALL
SELECT bank_id, blood_bank_id, 'name_state_unique', 'high_fallback'
FROM name_unique;

-- 3. Assert safety invariants before touching production table
DO $$
DECLARE
    v_total_candidates integer;
    v_dup_sources integer;
    v_dup_bbs integer;
BEGIN
    SELECT count(*) INTO v_total_candidates FROM _candidate_mapping;
    
    -- Invariant: Must have at least 3,500 deterministic matches
    IF v_total_candidates < 3500 THEN
        RAISE EXCEPTION 'Safety check failed: Candidate mapping count % is below minimum threshold of 3,500', v_total_candidates;
    END IF;

    -- Invariant: Zero duplicate source_bank_id
    SELECT count(*) INTO v_dup_sources
    FROM (SELECT source_bank_id FROM _candidate_mapping GROUP BY source_bank_id HAVING count(*) > 1) t;
    IF v_dup_sources > 0 THEN
        RAISE EXCEPTION 'Safety check failed: Found % duplicate source_bank_ids in candidate mapping', v_dup_sources;
    END IF;

    -- Invariant: Zero duplicate blood_bank_id
    SELECT count(*) INTO v_dup_bbs
    FROM (SELECT blood_bank_id FROM _candidate_mapping GROUP BY blood_bank_id HAVING count(*) > 1) t;
    IF v_dup_bbs > 0 THEN
        RAISE EXCEPTION 'Safety check failed: Found % duplicate blood_bank_ids in candidate mapping', v_dup_bbs;
    END IF;
END $$;

-- 4. Atomically repopulate stock_bank_mapping
TRUNCATE TABLE public.stock_bank_mapping;

INSERT INTO public.stock_bank_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
SELECT source_bank_id, blood_bank_id, match_method, match_confidence
FROM _candidate_mapping;

-- 5. Verification summary
SELECT 
    count(*) AS total_repaired_mappings,
    count(DISTINCT source_bank_id) AS unique_source_ids,
    count(DISTINCT blood_bank_id) AS unique_blood_bank_ids,
    count(*) FILTER (WHERE match_method = 'phone_state_unique') AS phone_matches,
    count(*) FILTER (WHERE match_method = 'name_state_unique') AS name_matches
FROM public.stock_bank_mapping;

COMMIT;
