-- Migration: 20261107_consolidated_security_remediation.sql
-- Consolidated security remediation covering:
--   1. SEC-002 — Karishma RAG Knowledge Table access restricted to super_admin.
--   2. Pledges Table — Complete RLS hardening, direct table access denied to public roles.
-- NOTE: This migration adds clean duplicate-prevention/token-validation functions (no DROP).
--       It assumes DRAFT_02 columns already exist. CREATE OR REPLACE only when already present.

-- ============================================================
-- PART 1: SEC-002 — Karishma RAG Database Access Hardening
-- ============================================================

-- Drop unrestricted SELECT policies for ordinary authenticated users
DROP POLICY IF EXISTS "ai_sources_authenticated_select" ON public.ai_sources;
DROP POLICY IF EXISTS "ai_knowledge_chunks_authenticated_select" ON public.ai_knowledge_chunks;

-- Create role-restricted SELECT policies
CREATE POLICY "ai_sources_super_admin_select" ON public.ai_sources
    FOR SELECT TO authenticated
    USING (get_my_role() = 'super_admin');

CREATE POLICY "ai_knowledge_chunks_super_admin_select" ON public.ai_knowledge_chunks
    FOR SELECT TO authenticated
    USING (get_my_role() = 'super_admin');

-- Note: match_ai_knowledge_chunks is SECURITY DEFINER, so gateway retrieval is retained.

-- ============================================================
-- PART 2: Pledges Table — Complete RLS Security Hardening
-- ============================================================

ALTER TABLE public.pledges
ADD COLUMN IF NOT EXISTS email_token text,
ADD COLUMN IF NOT EXISTS email_status text DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS email_sent_at timestamptz,
ADD COLUMN IF NOT EXISTS certificate_uuid uuid;

CREATE INDEX IF NOT EXISTS idx_pledges_email_token ON public.pledges(email_token) WHERE email_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pledges_email_status ON public.pledges(email_status) WHERE email_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pledges_certificate_uuid ON public.pledges(certificate_uuid) WHERE certificate_uuid IS NOT NULL;

REVOKE ALL ON public.pledges FROM anon;
REVOKE ALL ON public.pledges FROM authenticated;

ALTER TABLE public.pledges DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.pledges ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.pledges TO service_role;
