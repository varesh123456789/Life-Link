-- Index bank_id on staging stock table to avoid full sequential scans across 367k+ rows
-- during /directory parallel batch lookups (prevents intermittent statement-timeout HTTP 500s).
CREATE INDEX IF NOT EXISTS idx_blood_stock_import_staging_bank_id
  ON public.blood_stock_import_staging (bank_id);
