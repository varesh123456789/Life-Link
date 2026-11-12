-- ============================================================
-- Migration: 202611070001_comprehensive_security_remediation.sql
-- Title: Comprehensive LifeLink Security Remediation (Authoritative Consolidated Patch)
-- Covers: SEC-001 (Delivery State & Attempt Fencing),
--         SEC-002 (Karishma RAG Hardened Retrieval & Table RLS),
--         SEC-003 (Certificate Enumeration Resistance & Dual Rate Limiting),
--         SEC-004 (Authoritative create_pledge RPC with Duplicate Privacy & UUID Suffix),
--         SEC-005 (Pledges Table Direct Access Revocation & Hardened RLS)
-- ============================================================

-- Ensure required crypto extensions are active
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Ensure certificate sequence exists
CREATE SEQUENCE IF NOT EXISTS public.pledge_certificate_number_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

GRANT USAGE, SELECT ON SEQUENCE public.pledge_certificate_number_seq TO anon, authenticated, service_role;


-- ============================================================
-- PART 1: SEC-001 — Reliable Delivery State Model & Fencing
-- ============================================================

-- 1. Ensure all delivery tracking columns exist on public.pledges
ALTER TABLE public.pledges
  ADD COLUMN IF NOT EXISTS email_token text,
  ADD COLUMN IF NOT EXISTS email_status text DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_attempt_id uuid,
  ADD COLUMN IF NOT EXISTS certificate_uuid uuid;

-- 2. Update check constraint on email_status to support state machine ('sending', 'delivered', 'failed', 'pending', and legacy 'sent')
ALTER TABLE public.pledges DROP CONSTRAINT IF EXISTS pledges_email_status_check;
ALTER TABLE public.pledges ADD CONSTRAINT pledges_email_status_check
  CHECK (email_status IN ('pending', 'sending', 'delivered', 'failed', 'sent'));

-- 3. Indexes for delivery lookups
CREATE INDEX IF NOT EXISTS idx_pledges_email_status ON public.pledges(email_status) WHERE email_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pledges_email_token ON public.pledges(email_token) WHERE email_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_pledges_certificate_uuid ON public.pledges(certificate_uuid) WHERE certificate_uuid IS NOT NULL;

-- 4. Clean up legacy functions
DROP FUNCTION IF EXISTS public.claim_email_token(text, text);
DROP FUNCTION IF EXISTS public.complete_email_delivery(text, text);
DROP FUNCTION IF EXISTS public.complete_email_delivery(text, text, uuid);
DROP FUNCTION IF EXISTS public.fail_email_delivery(text, text);
DROP FUNCTION IF EXISTS public.fail_email_delivery(text, text, uuid);
DROP FUNCTION IF EXISTS public.validate_email_token(text, text);

-- 5. RPC: Claim Email Token (moves pending/failed/stale sending to 'sending' and generates unique delivery_attempt_id)
CREATE OR REPLACE FUNCTION public.claim_email_token(
  p_certificate_number text,
  p_email_token text
)
RETURNS TABLE(
  valid boolean,
  email text,
  full_name text,
  certificate_number text,
  delivery_attempt_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_email text;
  v_full_name text;
  v_cert_number text;
  v_attempt_id uuid := gen_random_uuid();
BEGIN
  UPDATE public.pledges
  SET
    email_status = 'sending',
    email_sent_at = now(),
    delivery_attempt_id = v_attempt_id
  WHERE
    pledges.certificate_number = p_certificate_number
    AND pledges.email_token = p_email_token
    AND (
      pledges.email_status IN ('pending', 'failed')
      OR (pledges.email_status = 'sending' AND pledges.email_sent_at < now() - interval '2 minutes')
    )
    AND age(now(), pledges.pledged_at) <= interval '5 minutes'
  RETURNING
    pledges.email,
    pledges.full_name,
    pledges.certificate_number
  INTO
    v_email,
    v_full_name,
    v_cert_number;

  IF v_cert_number IS NULL THEN
    RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text, NULL::uuid;
    RETURN;
  END IF;

  RETURN QUERY SELECT true, v_email, v_full_name, v_cert_number, v_attempt_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_email_token(text, text) TO anon, authenticated, service_role;

-- 6. RPC: Complete Email Delivery (fenced by attempt ID)
CREATE OR REPLACE FUNCTION public.complete_email_delivery(
  p_certificate_number text,
  p_email_token text,
  p_delivery_attempt_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  UPDATE public.pledges
  SET
    email_token = NULL,
    email_status = 'delivered',
    email_sent_at = now()
  WHERE
    pledges.certificate_number = p_certificate_number
    AND pledges.email_token = p_email_token
    AND pledges.delivery_attempt_id = p_delivery_attempt_id
    AND pledges.email_status = 'sending';

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.complete_email_delivery(text, text, uuid) TO anon, authenticated, service_role;

-- 7. RPC: Fail Email Delivery (fenced by attempt ID, unlocks for retry)
CREATE OR REPLACE FUNCTION public.fail_email_delivery(
  p_certificate_number text,
  p_email_token text,
  p_delivery_attempt_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  UPDATE public.pledges
  SET
    email_status = 'failed'
  WHERE
    pledges.certificate_number = p_certificate_number
    AND pledges.email_token = p_email_token
    AND pledges.delivery_attempt_id = p_delivery_attempt_id
    AND pledges.email_status = 'sending';

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fail_email_delivery(text, text, uuid) TO anon, authenticated, service_role;


-- ============================================================
-- PART 2: SEC-002 — Karishma RAG Hardened Retrieval & Table RLS
-- ============================================================

-- 1. Hardened Retrieval Function
CREATE OR REPLACE FUNCTION public.match_ai_knowledge_chunks(
    query_embedding extensions.vector(768),
    match_threshold FLOAT DEFAULT 0.65,
    match_count INT DEFAULT 5
)
RETURNS TABLE (
    id UUID,
    source_id UUID,
    source_title TEXT,
    source_authority TEXT,
    chunk_text TEXT,
    chunk_index INT,
    metadata JSONB,
    similarity FLOAT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
    safe_match_count INT;
    safe_threshold FLOAT;
    is_anon boolean;
BEGIN
    -- Determine caller role
    is_anon := (auth.role() = 'anon');

    -- Enforce stricter limits and filtering for anonymous callers
    IF is_anon THEN
        safe_match_count := LEAST(GREATEST(COALESCE(match_count, 3), 1), 5);
        safe_threshold := GREATEST(COALESCE(match_threshold, 0.65), 0.70);
    ELSE
        safe_match_count := LEAST(GREATEST(COALESCE(match_count, 5), 1), 20);
        safe_threshold := COALESCE(match_threshold, 0.65);
    END IF;

    RETURN QUERY
    SELECT
        c.id,
        c.source_id,
        s.title AS source_title,
        s.authority AS source_authority,
        c.chunk_text,
        c.chunk_index,
        CASE
            WHEN is_anon THEN jsonb_strip_nulls(c.metadata - 'internal_notes' - 'system_instructions')
            ELSE c.metadata
        END AS metadata,
        (1 - (c.embedding <=> query_embedding))::FLOAT AS similarity
    FROM public.ai_knowledge_chunks c
    JOIN public.ai_sources s ON s.id = c.source_id
    WHERE (1 - (c.embedding <=> query_embedding)) >= safe_threshold
      AND (
        NOT is_anon
        OR (
          s.source_type IN ('document', 'guideline', 'faq', 'medical_authority', 'platform_doc')
          AND COALESCE(s.metadata->>'classification', 'public') != 'internal'
          AND COALESCE(c.metadata->>'classification', 'public') != 'internal'
        )
      )
    ORDER BY c.embedding <=> query_embedding ASC
    LIMIT safe_match_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.match_ai_knowledge_chunks(extensions.vector(768), FLOAT, INT)
    TO authenticated, anon, service_role;

-- 2. Restrict direct table SELECT on AI knowledge tables to super_admin
ALTER TABLE public.ai_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_knowledge_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_sources_authenticated_select" ON public.ai_sources;
DROP POLICY IF EXISTS "ai_sources_super_admin_select" ON public.ai_sources;
DROP POLICY IF EXISTS "ai_knowledge_chunks_authenticated_select" ON public.ai_knowledge_chunks;
DROP POLICY IF EXISTS "ai_knowledge_chunks_super_admin_select" ON public.ai_knowledge_chunks;

CREATE POLICY "ai_sources_super_admin_select" ON public.ai_sources
    FOR SELECT TO authenticated
    USING (get_my_role() = 'super_admin');

CREATE POLICY "ai_knowledge_chunks_super_admin_select" ON public.ai_knowledge_chunks
    FOR SELECT TO authenticated
    USING (get_my_role() = 'super_admin');


-- ============================================================
-- PART 3: SEC-003 — Certificate Enumeration Resistance & Rate Limiting
-- ============================================================

CREATE TABLE IF NOT EXISTS public.certificate_lookup_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_ip TEXT NOT NULL,
    certificate_number TEXT NOT NULL,
    looked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cert_lookup_ip_time
ON public.certificate_lookup_logs(client_ip, looked_at);

CREATE INDEX IF NOT EXISTS idx_cert_lookup_cert_time
ON public.certificate_lookup_logs(certificate_number, looked_at);

ALTER TABLE public.certificate_lookup_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.certificate_lookup_logs FROM anon, authenticated;
GRANT ALL ON public.certificate_lookup_logs TO service_role;

DROP FUNCTION IF EXISTS public.get_certificate_by_number(text);

CREATE OR REPLACE FUNCTION public.get_certificate_by_number(
  cert_number text
)
RETURNS TABLE(
  certificate_number text,
  full_name text,
  city text,
  pledged_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_client_ip text;
  v_lookup_count_ip int;
  v_lookup_count_cert int;
BEGIN
  -- Extract client IP from headers if present
  v_client_ip := coalesce(
    current_setting('request.headers', true)::json->>'x-forwarded-for',
    current_setting('request.headers', true)::json->>'cf-connecting-ip',
    'unknown'
  );

  -- 1. IP-based rate limit: max 30 lookups/min per IP
  IF v_client_ip != 'unknown' THEN
    SELECT count(*) INTO v_lookup_count_ip
    FROM public.certificate_lookup_logs
    WHERE certificate_lookup_logs.client_ip = v_client_ip
      AND certificate_lookup_logs.looked_at > now() - interval '1 minute';

    IF v_lookup_count_ip >= 30 THEN RETURN; END IF;
  END IF;

  -- 2. Certificate-based rate limit: max 5 lookups/min per certificate (blocks header-rotating scrapers)
  SELECT count(*) INTO v_lookup_count_cert
  FROM public.certificate_lookup_logs
  WHERE certificate_lookup_logs.certificate_number = cert_number
    AND certificate_lookup_logs.looked_at > now() - interval '1 minute';

  IF v_lookup_count_cert >= 5 THEN RETURN; END IF;

  -- Log attempt
  INSERT INTO public.certificate_lookup_logs (client_ip, certificate_number)
  VALUES (v_client_ip, cert_number);

  -- Return ONLY safe public fields (zero donor PII: no email, phone, DOB, pincode, or tokens)
  RETURN QUERY
  SELECT p.certificate_number, p.full_name, p.city, p.pledged_at
  FROM public.pledges p
  WHERE p.certificate_number = cert_number
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_certificate_by_number(text) TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.get_certificate_by_number(text) IS
  'SEC-003 Hardened: Dual rate-limited public certificate lookup returning strictly non-sensitive fields.';


-- ============================================================
-- PART 4: SEC-004 — Authoritative create_pledge RPC
-- ============================================================

DROP FUNCTION IF EXISTS public.create_pledge(text, text, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.create_pledge(
  text, text, text, boolean, boolean,
  text, date, text, text, text, text
);

CREATE OR REPLACE FUNCTION public.create_pledge(
  p_full_name text,
  p_email text,
  p_city text,
  p_age_confirmed boolean,
  p_pledge_confirmed boolean,
  p_gender text DEFAULT NULL,
  p_date_of_birth date DEFAULT NULL,
  p_mobile_number text DEFAULT NULL,
  p_state text DEFAULT NULL,
  p_district text DEFAULT NULL,
  p_pincode text DEFAULT NULL
)
RETURNS TABLE(
  id uuid,
  success boolean,
  certificate_number text,
  pledged_at timestamptz,
  email_token text,
  error text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id uuid;
  v_cert_number text;
  v_seq_num bigint;
  v_pledged_at timestamptz;
  v_age_years int;
  v_existing_cert text;
  v_existing_id uuid;
  v_existing_pledged_at timestamptz;
  v_email_token text;
  v_cert_uuid uuid;
  v_uuid_suffix text;
BEGIN
  -- 1. Input Validation
  IF p_full_name IS NULL OR trim(p_full_name) = '' THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Full name is required'::text;
    RETURN;
  END IF;

  IF p_email IS NULL OR trim(p_email) = '' THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Email is required'::text;
    RETURN;
  END IF;

  IF p_city IS NULL OR trim(p_city) = '' THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'City is required'::text;
    RETURN;
  END IF;

  IF p_age_confirmed IS NOT TRUE THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Age confirmation is required'::text;
    RETURN;
  END IF;

  IF p_pledge_confirmed IS NOT TRUE THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Pledge confirmation is required'::text;
    RETURN;
  END IF;

  IF p_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Invalid email format'::text;
    RETURN;
  END IF;

  IF length(p_full_name) > 255 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Full name is too long'::text;
    RETURN;
  END IF;

  IF length(p_email) > 255 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Email is too long'::text;
    RETURN;
  END IF;

  IF length(p_city) > 255 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'City is too long'::text;
    RETURN;
  END IF;

  IF p_gender IS NOT NULL AND p_gender NOT IN ('male', 'female', 'other') THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Invalid gender value'::text;
    RETURN;
  END IF;

  IF p_date_of_birth IS NOT NULL THEN
    v_age_years := extract(year FROM age(now(), p_date_of_birth));
    IF v_age_years < 18 THEN
      RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Must be at least 18 years old'::text;
      RETURN;
    END IF;
  END IF;

  IF p_mobile_number IS NOT NULL AND length(p_mobile_number) > 20 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Mobile number is too long'::text;
    RETURN;
  END IF;

  IF p_state IS NOT NULL AND length(p_state) > 100 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'State name is too long'::text;
    RETURN;
  END IF;

  IF p_district IS NOT NULL AND length(p_district) > 100 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'District name is too long'::text;
    RETURN;
  END IF;

  IF p_pincode IS NOT NULL AND length(p_pincode) > 20 THEN
    RETURN QUERY SELECT NULL::uuid, false, NULL::text, NULL::timestamptz, NULL::text, 'Pincode is too long'::text;
    RETURN;
  END IF;

  p_email := lower(trim(p_email));

  -- 2. Privacy-Protected Duplicate Email Check (Prevents email enumeration attacks)
  SELECT
    pledges.id,
    pledges.certificate_number,
    pledges.pledged_at
  INTO
    v_existing_id,
    v_existing_cert,
    v_existing_pledged_at
  FROM public.pledges
  WHERE lower(trim(pledges.email)) = p_email
  LIMIT 1;

  IF v_existing_cert IS NOT NULL THEN
    -- Return generic success without revealing certificate number or token
    RETURN QUERY SELECT
      NULL::uuid,
      true,
      NULL::text,
      NULL::timestamptz,
      NULL::text,
      NULL::text;
    RETURN;
  END IF;

  -- 3. Certificate Number Generation (Sequence + 8-char UUID suffix for 4.3B enumeration resistance)
  v_seq_num := nextval('public.pledge_certificate_number_seq');
  v_cert_uuid := gen_random_uuid();
  v_uuid_suffix := substring(replace(v_cert_uuid::text, '-', ''), 1, 8);
  v_cert_number := 'LL-PLEDGE-' ||
                   lpad(v_seq_num::text, 6, '0') ||
                   '-' ||
                   v_uuid_suffix;

  v_pledged_at := now();
  v_id := gen_random_uuid();

  -- 4. Email Token Generation (128-bit cryptographically secure hex token)
  v_email_token := encode(gen_random_bytes(16), 'hex');

  -- 5. Insert Record
  INSERT INTO public.pledges (
    id,
    full_name,
    email,
    city,
    age_confirmed,
    pledge_confirmed,
    certificate_number,
    certificate_uuid,
    pledged_at,
    gender,
    date_of_birth,
    mobile_number,
    state,
    district,
    pincode,
    email_token,
    email_status
  ) VALUES (
    v_id,
    trim(p_full_name),
    p_email,
    trim(p_city),
    true,
    true,
    v_cert_number,
    v_cert_uuid,
    v_pledged_at,
    p_gender,
    p_date_of_birth,
    p_mobile_number,
    p_state,
    p_district,
    p_pincode,
    v_email_token,
    'pending'
  );

  RETURN QUERY SELECT
    v_id,
    true,
    v_cert_number::text,
    v_pledged_at,
    v_email_token::text,
    NULL::text;

EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT
    NULL::uuid,
    false,
    NULL::text,
    NULL::timestamptz,
    NULL::text,
    ('Error creating pledge: ' || sqlstate || ' ' || sqlerrm)::text;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_pledge(
  text, text, text, boolean, boolean,
  text, date, text, text, text, text
) TO anon, authenticated, service_role;


-- ============================================================
-- PART 5: SEC-005 — Pledges Table Direct Access Revocation & Hardened RLS
-- ============================================================

-- Drop all public open policies
DROP POLICY IF EXISTS "public_read_certificate" ON public.pledges;
DROP POLICY IF EXISTS "public_insert_pledge" ON public.pledges;
DROP POLICY IF EXISTS "no_update_pledge" ON public.pledges;
DROP POLICY IF EXISTS "no_delete_pledge" ON public.pledges;

-- Revoke direct table manipulation from anon and authenticated roles
REVOKE ALL ON public.pledges FROM anon;
REVOKE ALL ON public.pledges FROM authenticated;

-- Ensure RLS is active
ALTER TABLE public.pledges ENABLE ROW LEVEL SECURITY;

-- Grant table management exclusively to service_role (and SECURITY DEFINER functions)
GRANT ALL ON public.pledges TO service_role;
