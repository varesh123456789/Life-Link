-- ============================================================
-- post-import.sql — run after importing seed_blood_banks.csv
-- ============================================================
-- This is only needed if you used the CSV path (Studio "Import data
-- from CSV"). It does two things:
--
--   1. Sets verified = true for every row in public.blood_banks.
--      The requester dashboard's destination-blood-bank picker
--      filters on verified = true, so without this update the
--      picker will still see zero rows.
--
--   2. Creates a unique index on source_id so future SQL seeds
--      (or ON CONFLICT statements) work idempotently. Skip if
--      the index already exists.

BEGIN;

-- (1) Mark all rows verified. The CSV's "true" string usually
-- converts to a Postgres boolean correctly, but this is a safety
-- net in case the import left the column as text or null.
UPDATE public.blood_banks
   SET verified = TRUE
 WHERE verified IS DISTINCT FROM TRUE;

-- (2) Unique index on source_id. Idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS blood_banks_source_id_unique
  ON public.blood_banks (source_id);

COMMIT;

-- Verification:
--   SELECT count(*)                         AS total FROM public.blood_banks;
--   SELECT count(*) FILTER (WHERE verified) AS verified FROM public.blood_banks;
