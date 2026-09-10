// scripts/seed/generate-seed-blood-banks.mjs
//
// Reads the static blood-banks dataset (public/data/blood_banks.json) and emits
// both a SQL file and a CSV file. You can apply either:
//
//   1. SQL file (recommended):
//        node scripts/seed/generate-seed-blood-banks.mjs
//        # Then paste scripts/seed/seed_blood_banks.sql into the Supabase SQL editor.
//
//   2. CSV file (Studio import):
//        In the Supabase Studio, open the public.blood_banks table, click
//        "Insert" → "Import data from CSV", upload the file, map columns,
//        import. Then run the small companion UPDATE in scripts/seed/post-import.sql
//        in the SQL editor to set verified = true for all rows.
//
// Output files:
//   - scripts/seed/seed_blood_banks.sql   (full SQL with BEGIN/COMMIT + 10 chunks)
//   - scripts/seed/seed_blood_banks.csv   (12 columns matching public.blood_banks)
//   - scripts/seed/post-import.sql        (UPDATE verified=true + unique index, for CSV path)

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..', '..');

const SOURCE_JSON = join(ROOT, 'public', 'data', 'blood_banks.json');
const OUTPUT_SQL = join(__dirname, 'seed_blood_banks.sql');
const OUTPUT_CSV = join(__dirname, 'seed_blood_banks.csv');
const OUTPUT_POST = join(__dirname, 'post-import.sql');

const CHUNK_SIZE = 500;

// SQL-escape a string value. We double single-quotes and backslashes.
const sqlEscape = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') {
    if (Number.isNaN(v) || !Number.isFinite(v)) return 'NULL';
    return String(v);
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  const s = String(v);
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
};

const buildInsert = (chunk) => {
  const cols = [
    'source_id', 'name', 'state', 'district', 'city', 'address',
    'pincode', 'phone', 'verified', 'component_enabled',
    'latitude', 'longitude',
  ];
  const valuesSql = chunk
    .map((r) => `  (${cols.map((c) => sqlEscape(r[c])).join(', ')})`)
    .join(',\n');
  return `INSERT INTO public.blood_banks (${cols.join(', ')})
VALUES
${valuesSql}
ON CONFLICT (source_id) DO NOTHING;`;
};

// RFC 4180 CSV escape.
const csvEscape = (v) => {
  if (v === null || v === undefined) return '';
  const s = String(v);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
};

const main = () => {
  const raw = readFileSync(SOURCE_JSON, 'utf8');
  const json = JSON.parse(raw);
  const banks = json.bloodBanks || [];

  // Shape: only the columns we know exist on public.blood_banks.
  const rows = banks.map((b) => ({
    source_id: b.id ?? null,
    name: b.name ?? null,
    state: b.state ?? null,
    district: b.district ?? null,
    city: b.city ?? null,
    address: b.address ?? null,
    pincode: b.pincode ? String(b.pincode) : null,
    phone: b.contactNo || b.mobile || null,
    verified: true,
    component_enabled: b.hasComponent === true,
    latitude: typeof b.lat === 'number' ? b.lat : null,
    longitude: typeof b.lng === 'number' ? b.lng : null,
  }));

  // ── SQL output ──────────────────────────────────────────────────────────
  const sqlHeader = `-- ============================================================
-- Seed public.blood_banks with the static LifeLink dataset
-- ============================================================
-- Source: public/data/blood_banks.json  (${rows.length} records)
-- Target table: public.blood_banks
--   Columns used: source_id, name, state, district, city, address,
--                 pincode, phone, verified, component_enabled,
--                 latitude, longitude
--
-- How to apply:
--   1. Open the Supabase SQL editor for project mnyogjtdcmjeslbnvbsg
--   2. Paste the entire contents of this file and run.
--   3. The script is idempotent: ON CONFLICT (source_id) DO NOTHING
--      means re-running will not create duplicates.
--   4. The script ensures a unique index on source_id exists, so
--      even if the table was created without a unique constraint,
--      ON CONFLICT will work. No-op if the index already exists.
--
-- Verification (paste in the SQL editor after running):
--   SELECT count(*) FROM public.blood_banks;
--   SELECT count(*) FILTER (WHERE verified = true) FROM public.blood_banks;
-- ============================================================

BEGIN;

-- Ensure source_id is unique so ON CONFLICT works. Skip if it already is.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename  = 'blood_banks'
      AND indexdef ILIKE '%(source_id)%'
      AND indexdef ILIKE '%UNIQUE%'
  ) THEN
    CREATE UNIQUE INDEX blood_banks_source_id_unique
      ON public.blood_banks (source_id);
  END IF;
END $$;

`;

  const sqlFooter = `
COMMIT;

-- Verification queries (run separately, after the COMMIT):
--   SELECT count(*)                              AS total FROM public.blood_banks;
--   SELECT count(*) FILTER (WHERE verified)      AS verified FROM public.blood_banks;
--   SELECT count(*) FILTER (WHERE state = 'Maharashtra') AS mh FROM public.blood_banks;
`;

  const sqlParts = [sqlHeader];
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const chunkNum = Math.floor(i / CHUNK_SIZE) + 1;
    const totalChunks = Math.ceil(rows.length / CHUNK_SIZE);
    sqlParts.push(`\n-- ── Chunk ${chunkNum}/${totalChunks} (rows ${i + 1}..${Math.min(i + CHUNK_SIZE, rows.length)}) ──\n`);
    sqlParts.push(buildInsert(chunk));
  }
  sqlParts.push(sqlFooter);
  const sqlText = sqlParts.join('\n');
  writeFileSync(OUTPUT_SQL, sqlText, 'utf8');

  // ── CSV output ──────────────────────────────────────────────────────────
  const csvCols = [
    'source_id', 'name', 'state', 'district', 'city', 'address',
    'pincode', 'phone', 'verified', 'component_enabled',
    'latitude', 'longitude',
  ];
  const csvLines = [csvCols.join(',')];
  for (const r of rows) {
    csvLines.push(csvCols.map((c) => csvEscape(r[c])).join(','));
  }
  const csvText = csvLines.join('\n');
  writeFileSync(OUTPUT_CSV, csvText, 'utf8');

  // ── Post-import SQL (for the CSV path) ─────────────────────────────────
  const postImportSql = `-- ============================================================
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
`;

  writeFileSync(OUTPUT_POST, postImportSql, 'utf8');

  console.log(JSON.stringify({
    sourceRows: rows.length,
    sql: { path: OUTPUT_SQL, bytes: Buffer.byteLength(sqlText, 'utf8'), chunks: Math.ceil(rows.length / CHUNK_SIZE) },
    csv: { path: OUTPUT_CSV, bytes: Buffer.byteLength(csvText, 'utf8') },
    postImportSql: { path: OUTPUT_POST, bytes: Buffer.byteLength(postImportSql, 'utf8') },
  }, null, 2));
};

main();
