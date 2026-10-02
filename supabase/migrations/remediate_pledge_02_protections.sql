-- ============================================================
-- REMEDIATION — PLEDGE-02 (HIGH) — MINIMUM PROTECTIONS
-- Root cause: missing duplicate-prevention, no token verification
-- at DB layer, sequential certificate numbers enumerable,
-- no UUID-based certificate.
-- Apply only essential protections that don't break architecture.
-- ============================================================

-- 1. Add missing columns (align with DRAFT_02; do NOT drop existing)
ALTER TABLE public.pledges
ADD COLUMN IF NOT EXISTS email_token text,
ADD COLUMN IF NOT EXISTS certificate_uuid uuid;

-- 2. Add index for token validation (used by edge function / verification)
CREATE INDEX IF NOT EXISTS idx_pledges_email_token
ON public.pledges(email_token)
WHERE email_token IS NOT NULL;

-- 3. Add index for UUID cert
CREATE INDEX IF NOT EXISTS idx_pledges_certificate_uuid
ON public.pledges(certificate_uuid)
WHERE certificate_uuid IS NOT NULL;

-- 4. Prevent duplicate pledges per email (privacy + abuse protection)
ALTER TABLE public.pledges
ADD CONSTRAINT pledges_email_unique
UNIQUE (email);

-- 5. Update create_pledge RPC to enforce duplication + token generation
-- (Note: RPC source file updated separately; this migration ensures
-- DB schema supports it.)
