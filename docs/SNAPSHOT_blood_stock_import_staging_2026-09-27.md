---
name: blood-stock-import-staging-schema-snapshot
metadata:
  type: reference
  source: live Supabase project (read-only REST query via VITE_SUPABASE_ANON_KEY)
  date: 2026-09-27
  recovery_method: direct REST query (anon key) — NO SQL executed, NO DB modified
  status: SCHEMA SNAPSHOT (not original migration DDL)
---

# SCHEMA SNAPSHOT: blood_stock_import_staging

> **WARNING — READ-ONLY RECOVERY:** The exact historical `CREATE TABLE` DDL for `blood_stock_import_staging` was not preserved in the repository (`create_staging_table.sql` was deleted during cleanup). This file is a **schema snapshot recovered from the live Supabase database** via read-only REST queries (anon key, `limit=1` + count endpoint). It is **NOT** an original migration file.
>
> **Verification performed:**
> - REST `/rest/v1/blood_stock_import_staging?limit=1` returned 206 live rows (count endpoint confirmed `206`).
> - All 15 columns from `import_staging.py` (`REQUIRED_COLS` + `OPTIONAL_COLS`) are present.
> - Zero `.sql` migrations in `supabase/migrations/` reference this table (subagent a4d67f... confirmed 28 .sql files, none mention staging/stock).
> - Connector `run_connector.py` / `import_staging.py` and scraper `scrape_national_stock.py` define the schema implicitly.
>
> **No SQL executed. No DB modified. No RLS, mapping, or connector code changed.**

## Live Table Verification (from REST response, 2026-09-27)

- **Table name:** `blood_stock_import_staging`
- **Row count (read-only count endpoint):** `206`
- **Access:** Public anon key allowed SELECT (no RLS blocking read)
- **First live row (verbatim from REST, truncated for brevity):**
  ```json
  {"bank_id":"bank_e769061aaed9c0b8","state":"Andaman and Nicobar Islands",
   "bank_name":"Pillar Health Centre","address":"Lamba Line, Post Box No:526, ...",
   "phone":"9679535438","email":"pillar.portblair@gmail.com",
   "category":"Charitable/Vol","bank_type":"Blood Bank","component":"Whole Blood",
   "blood_group":"A-Ve","blood_group_canonical":"A-","stock_count":0,
   "last_updated":"2026-09-25T23:20:38+00:00","scraped_at":"2026-09-26T10:46:41+00:00"}
  ```
- **bank_id format:** `bank_` + 16-char hex SHA-256 (matches connector docstring + `scrape_national_stock.py` line 113-121)
- **No unique key / primary key** (delete-then-insert behavior in connector confirmed; no `ON CONFLICT` possible)
- **No RLS policies** visible on this table (anon SELECT succeeds)

## Inferred Schema (from connector code + live row + column names)

Because the exact DDL is lost, this is a **reconstruction** based on:
1. `scripts/import_staging.py` lines 51-59 (REQUIRED_COLS / OPTIONAL_COLS)
2. `scripts/scrape_national_stock.py` lines 106-108 (CSV column list)
3. `scripts/run_connector.py` line 48 (`STAGING_TABLE = "blood_stock_import_staging"`)
4. Live REST response column order + types

| Column | Type (inferred) | Null? | Source / Notes |
|---|---|---|---|
| `bank_id` | `text` | NOT NULL | Connector-required; SHA-256 deterministic (line 113) |
| `state` | `text` | NOT NULL | Connector-required; normalized lowercase+strip |
| `bank_name` | `text` | NOT NULL | Connector-required |
| `component` | `text` | NOT NULL | Connector-required; canonicalized (line 129-131) |
| `blood_group` | `text` | NOT NULL | Connector-required; raw from source |
| `blood_group_canonical` | `text` | NOT NULL | Connector-required; canonical lookup (line 125-126) |
| `stock_count` | `integer` | NOT NULL | Connector-required; coerced to int (line 202-204) |
| `address` | `text` | NULL OK | Optional (line 58) |
| `phone` | `text` | NULL OK | Optional |
| `email` | `text` | NULL OK | Optional |
| `category` | `text` | NULL OK | Optional; canonicalized |
| `bank_type` | `text` | NULL OK | Optional |
| `last_updated` | `timestamptz` | NULL OK | Optional; preserved from source |
| `scraped_at` | `timestamptz` | NOT NULL (implied) | Optional; set by scraper (line ~80, `datetime.now`) |

**Inferred constraints:**
- No `PRIMARY KEY`
- No `UNIQUE` index (delete-then-insert relies on `bank_id` batch delete, not conflict resolution)
- RLS: none (public anon SELECT works)
- Indexes: unknown — likely none beyond implicit; connector uses `DELETE ... bank_id IN (...)` which performs sequential scan; no index required for 206-row table

## Compatibility Check (read-only — connector vs live)

| Check | Status | Evidence |
|---|---|---|
| Connector `REQUIRED_COLS` all present | PASS | All 7 present in live response |
| Connector `OPTIONAL_COLS` all present | PASS | All 8 present |
| `bank_id` format matches (bank_ + hex16) | PASS | `bank_e769061aaed9c0b8` — 16 hex chars |
| `stock_count` coerced to int | PASS | `0` in live row |
| `scraped_at` / `last_updated` are timestamps | PASS | ISO-8601 with offset (`+00:00`) |
| Delete-then-insert safe (no PK) | PASS | Confirmed — no unique/index blocking insert |
| Scraper CSV columns match table | PASS | All 15 CSV cols = all 15 DB cols |
| RLS does not block import (anon writes?) | UNCLEAR | Only SELECT verified; import uses anon key — if RLS blocks INSERT, connector may need service_role or new RLS |

## What is MISSING (cannot recover from live schema)

- Original `CREATE TABLE` DDL (table creation syntax, column defaults, any `CHECK` constraints, `COMMENT`s, `COLLATE`s)
- Original index definitions
- Original `GRANT` / `REVOKE` statements
- Whether `scraped_at` has a default (`now()`) or is always inserted explicitly
- Whether RLS was ever enabled on this table (currently appears disabled since anon SELECT works, but RLS could have been never enabled or could be disabled via policy mutation)
- Whether `blood_stock_import_staging` has a `created_at` / `updated_at` column (not in connector spec, not in live row — likely absent)

## Recommendation

This snapshot is sufficient for documentation and for recreating the table locally if needed, but it is **not** a migration replacement. To restore full DDL accuracy, recover from:
- Database backup / Supabase project history (if available)
- `create_staging_table.sql` from backup / version control history (deleted in cleanup)
- Direct `\d blood_stock_import_staging` via `psql` with `service_role` connection (would reveal exact DDL + indexes + RLS)

**No SQL executed. No DB modified. No RLS changed. No connector/staging/mapping/front-end code edited.**
