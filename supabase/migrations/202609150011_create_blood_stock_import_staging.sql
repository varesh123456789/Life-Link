-- ============================================================
-- PREREQUISITE: blood_stock_import_staging table creation
-- ============================================================
-- Purpose:
--   The migration 20260930_atomic_staging_buffer.sql and
--   20261001_repair_stock_bank_mapping.sql both reference
--   public.blood_stock_import_staging, but no CREATE TABLE
--   migration exists for it in the repository (DDL was lost
--   during prior cleanup). This migration creates the table
--   with the exact schema recovered from the live Supabase
--   database snapshot (docs/SNAPSHOT_blood_stock_import_staging_2026-09-27.md),
--   matching the e-RaktKosh connector schema (scripts/run_connector.py,
--   scripts/import_staging.py, scripts/scrape_eraktkosh.py).
--
--   This is a pure schema prerequisite — no connector logic,
--   scraper code, or production data is modified.
--
--   Placed immediately before 20260930 in the migration order
--   so the staging buffer and repair migrations can operate on
--   a fresh Preview database.
-- ============================================================

-- Create the staging table matching the live production schema.
-- Verified against the 2026-09-27 snapshot and the connector
-- source files (import_staging.py, scrape_eraktkosh.py).
CREATE TABLE IF NOT EXISTS public.blood_stock_import_staging (
    bank_id text NOT NULL,
    state text NOT NULL,
    bank_name text NOT NULL,
    address text,
    phone text,
    email text,
    category text,
    bank_type text,
    component text NOT NULL,
    blood_group text NOT NULL,
    blood_group_canonical text NOT NULL,
    stock_count integer NOT NULL,
    last_updated timestamp with time zone,
    scraped_at timestamp with time zone
);

-- Enable RLS and establish the same policy regime that 20260930
-- applies when it runs after this migration. This ensures that
-- a fresh Preview DB has consistent RLS state from the start.
ALTER TABLE public.blood_stock_import_staging ENABLE ROW LEVEL SECURITY;

-- Public anon SELECT is permitted (matches live production behaviour
-- where anon key SELECT succeeds on this table). The 20260930 migration
-- will later strip INSERT/DELETE anon policies; this just sets the
-- baseline so the table is readable out-of-the-box.
CREATE POLICY IF NOT EXISTS "Allow public read-only select"
    ON public.blood_stock_import_staging
    FOR SELECT
    TO anon, authenticated
    USING (true);