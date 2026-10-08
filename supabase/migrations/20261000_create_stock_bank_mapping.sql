-- ============================================================
-- PREREQUISITE: stock_bank_mapping table creation
-- ============================================================
-- Purpose:
--   Migration 20261001_repair_stock_bank_mapping.sql references
--   public.stock_bank_mapping but no CREATE TABLE migration
--   exists in the repository. This migration creates the table
--   with the exact schema recovered from the live Supabase
--   database snapshot (docs/SNAPSHOT_stock_bank_mapping_2026-10-01.md).
--
--   This is a pure schema prerequisite — no connector logic,
--   scraper code, or production data is modified.
-- ============================================================

-- Create the stock_bank_mapping table matching the live production schema.
CREATE TABLE IF NOT EXISTS public.stock_bank_mapping (
    source_bank_id text NOT NULL,
    blood_bank_id uuid NOT NULL,
    match_method text NOT NULL,
    match_confidence text NOT NULL
);

-- Create indexes for query performance (matches live production)
CREATE INDEX IF NOT EXISTS idx_stock_bank_mapping_source_bank_id ON public.stock_bank_mapping (source_bank_id);
CREATE INDEX IF NOT EXISTS idx_stock_bank_mapping_blood_bank_id ON public.stock_bank_mapping (blood_bank_id);

-- Grant access to service_role for migration operations
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_bank_mapping TO service_role;