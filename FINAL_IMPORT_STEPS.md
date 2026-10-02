=== CORRECT SUPABASE PROCEDURE (no schema change, CSV not imported to public.blood_stock) ===

PRE-STEP: Create staging table in SQL Editor
CREATE TEMP TABLE _stock_raw (bank_id TEXT, state TEXT, bank_name TEXT, address TEXT, phone TEXT, email TEXT, category TEXT, bank_type TEXT, component TEXT, blood_group TEXT, blood_group_canonical TEXT, stock_count INTEGER, last_updated TIMESTAMPTZ, scraped_at TIMESTAMPTZ);

METHOD (choose one):
A) Dashboard Table Editor: create table _stock_raw (same columns); then use Dashboard "Import CSV" → upload blood_stock_import_filtered.csv → target _stock_raw (NOT public.blood_stock).
B) If Storage available: upload CSV to bucket; COPY from signed URL using Supabase storage path.
C) If CSV available as text: split and insert batches (not practical for 103k).

AFTER _stock_raw loaded (verify SELECT COUNT(*) FROM _stock_raw = 103640):

INSERT procedure:
INSERT INTO public.blood_stock (blood_bank_id, source_bank_id, component, blood_group_canonical, stock_count, last_updated, scraped_at)
SELECT bb.id, s.bank_id, s.component, s.blood_group_canonical, s.stock_count, s.last_updated::timestamptz, s.scraped_at::timestamptz
FROM _stock_raw s JOIN public.blood_banks bb ON bb.source_id = s.bank_id
ON CONFLICT (blood_bank_id, component, blood_group_canonical) DO NOTHING;

VERIFICATION (run after insert):
SELECT COUNT(*) FROM public.blood_stock; -- must equal 103640
SELECT COUNT(*) FROM public.blood_stock bs LEFT JOIN public.blood_banks bb ON bs.blood_bank_id = bb.id WHERE bb.id IS NULL; -- 0
SELECT COUNT(DISTINCT blood_bank_id) FROM public.blood_stock; -- ~4198
SELECT blood_bank_id, component, blood_group_canonical, COUNT(*) FROM public.blood_stock GROUP BY blood_bank_id, component, blood_group_canonical HAVING COUNT(*)>1; -- 0
SELECT bs.blood_bank_id, bb.name, bs.component, bs.blood_group_canonical, bs.stock_count, bs.last_updated, bs.scraped_at FROM public.blood_stock bs JOIN public.blood_banks bb ON bs.blood_bank_id=bb.id ORDER BY bs.stock_count DESC LIMIT 10;

QUARANTINE CHECK (10 IDs should return 0):
SELECT COUNT(*) FROM public.blood_stock bs JOIN _stock_raw s ON bs.source_bank_id=s.bank_id WHERE s.bank_id IN ('bank_0bf47d581de07cdd','bank_1e288c1a3b89297c','bank_53c882e7107e91cd','bank_86995160d555223b','bank_9988c9ca732890bf','bank_a494316a0de01422','bank_aab69fc8631a403a','bank_c6460c5cfb735de6','bank_d2b1fb9cac138f88','bank_de45aa153aa37bc6','bank_f84db9140f779433');

STOP if count != 103640. Only reconnect frontend after verification passes.
