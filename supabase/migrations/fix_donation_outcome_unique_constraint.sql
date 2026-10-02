-- ============================================================
-- SECURITY FIX — MED-4 helper: schema-level idempotency for
-- donation outcomes
-- ============================================================
-- Purpose:
--   Hard backstop for duplicate donation credit. A UNIQUE constraint on
--   donations(request_id, donor_id) makes a second outcome row for the
--   same donation structurally impossible, even if a future bug in the
--   application or a different code path tries to insert one.
--
--   The primary MED-4 check lives in mark_donation_outcome
--   (fix_donation_outcome_authorization.sql); this constraint is the
--   defence-in-depth guarantee at the table level.
--
-- Deferred to a separate file ON PURPOSE:
--   If duplicate rows already exist in production, this migration REFUSES
--   to apply (RAISE EXCEPTION) rather than silently repairing data or
--   failing silently. The operator must review/clean the duplicates
--   manually (no automated data repair without approval) and then apply
--   this file. Because it is separated, the functional fix in
--   fix_donation_outcome_authorization.sql can still be rolled out while
--   cleanup is pending.
--
-- NON-DESTRUCTIVE: no data rewritten.
-- ============================================================

DO $$
DECLARE
  v_dup_pairs BIGINT;
BEGIN
  SELECT count(*) INTO v_dup_pairs
  FROM (
    SELECT request_id, donor_id
    FROM public.donations
    GROUP BY request_id, donor_id
    HAVING count(*) > 1
  ) d;

  IF v_dup_pairs > 0 THEN
    RAISE EXCEPTION 'ABORT: refusing to add donations(request_id, donor_id) unique constraint — % duplicate (request_id, donor_id) rows already exist. Review and clean them (with approval) before applying; duplicates are NOT auto-repaired.', v_dup_pairs;
  END IF;
END $$;

ALTER TABLE public.donations
  DROP CONSTRAINT IF EXISTS donations_request_donor_unique;

ALTER TABLE public.donations
  ADD CONSTRAINT donations_request_donor_unique UNIQUE (request_id, donor_id);