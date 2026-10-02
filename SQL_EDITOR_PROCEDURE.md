=== SUPABASE SQL EDITOR — EXACT PROCEDURE FOR blood_stock IMPORT ===
Source CSV: blood_stock_import_filtered.csv (103,640 rows; 170 quarantined excluded)
DO NOT import CSV directly into public.blood_stock (bank_id != blood_bank_id UUID).

STEP 1 — Create staging table (match CSV headers)
CREATE TEMP TABLE _stock_raw (
  bank_id TEXT,
  state TEXT,
  bank_name TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  category TEXT,
  bank_type TEXT,
  component TEXT,
  blood_group TEXT,
  blood_group_canonical TEXT,
  stock_count INTEGER,
  last_updated TIMESTAMPTZ,
  scraped_at TIMESTAMPTZ
);

STEP 2 — Load CSV into staging (via Storage COPY or manual import to temp)
-- Option A: Upload blood_stock_import_filtered.csv to Supabase Storage, then:
COPY _stock_raw FROM '/path/to/storage/blood_stock_import_filtered.csv' WITH (FORMAT csv, HEADER true, DELIMITER ',', QUOTE '"');
-- Option B: If CSV already in Storage bucket:
COPY _stock_raw FROM '/storage/v1/object/sign/blood_stock_import_filtered.csv' WITH (FORMAT csv, HEADER true);

STEP 3 — Verify staging count (must be 103,640; 170 quarantined already removed from CSV)
SELECT COUNT(*) FROM _stock_raw; -- expect 103,640
SELECT COUNT(DISTINCT bank_id) FROM _stock_raw; -- expect ~4198

STEP 4 — Verify mapping exists for all rows (should return 103,640)
SELECT COUNT(*) FROM _stock_raw s JOIN public.blood_banks bb ON bb.source_id = s.bank_id;

STEP 5 — INSERT into public.blood_stock with UUID mapping + UNIQUE protection
INSERT INTO public.blood_stock (blood_bank_id, source_bank_id, component, blood_group_canonical, stock_count, last_updated, scraped_at)
SELECT
  bb.id,
  s.bank_id,
  s.component,
  s.blood_group_canonical,
  s.stock_count,
  s.last_updated::timestamptz,
  s.scraped_at::timestamptz
FROM _stock_raw s
JOIN public.blood_banks bb ON bb.source_id = s.bank_id
ON CONFLICT (blood_bank_id, component, blood_group_canonical) DO NOTHING;

STEP 6 — Verify (run each separately in SQL Editor)
-- 6a Total rows (expect 103,640)
SELECT COUNT(*) AS total_rows FROM public.blood_stock;

-- 6b Orphaned (expect 0 — all blood_bank_id resolve to blood_banks.id)
SELECT COUNT(*) AS orphaned FROM public.blood_stock bs LEFT JOIN public.blood_banks bb ON bs.blood_bank_id = bb.id WHERE bb.id IS NULL;

-- 6c Duplicate unique keys (expect 0)
SELECT blood_bank_id, component, blood_group_canonical, COUNT(*) FROM public.blood_stock GROUP BY blood_bank_id, component, blood_group_canonical HAVING COUNT(*) > 1;

-- 6d Unique banks with stock (expect ~4198)
SELECT COUNT(DISTINCT blood_bank_id) AS unique_banks FROM public.blood_stock;

-- 6e Quarantine verification — none of the 11 quarantined IDs present
SELECT COUNT(*) AS quarantined_imported FROM public.blood_stock bs JOIN _stock_raw s ON bs.source_bank_id = s.bank_id WHERE s.bank_id IN ('bank_0bf47d581de07cdd','bank_1e288c1a3b89297c','bank_53c882e7107e91cd','bank_86995160d555223b','bank_9988c9ca732890bf','bank_a494316a0de01422','bank_aab69fc8631a403a','bank_c6460c5cfb735de6','bank_d2b1fb9cac138f88','bank_de45aa153aa37bc6','bank_f84db9140f779433');

-- 6f Sample 10 real joined records
SELECT bb.name AS bank_name, bs.blood_bank_id, bs.component, bs.blood_group_canonical, bs.stock_count, bs.last_updated, bs.scraped_at FROM public.blood_stock bs JOIN public.blood_banks bb ON bs.blood_bank_id = bb.id ORDER BY bs.stock_count DESC LIMIT 10;

NOTES:
- Do NOT drop/recreate public.blood_stock.
- Do NOT modify public.blood_banks.
- 170 quarantined rows excluded at CSV level (blood_stock_import_filtered.csv).
- ON CONFLICT DO NOTHING protects UNIQUE constraint; duplicates expected 0.
- After verification confirms 103,640, only then reconnect frontend.
