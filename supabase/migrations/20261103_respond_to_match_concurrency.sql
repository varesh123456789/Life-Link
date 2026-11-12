-- ============================================================
-- LIFELINK CONCURRENCY HARDENING: RESPOND_TO_MATCH
-- Migration: Parent-First Lock Protocol & NULL Input Hardening
-- ============================================================
-- Purpose:
--   1. Enforce Parent-First (requests -> matches) lock protocol to eliminate
--      circular waits during concurrent donor acceptance / sibling invalidation.
--   2. Guard against PostgreSQL NULL three-valued logic in response validation.
--   3. Apply SECURITY DEFINER search_path hardening (SET search_path = '').
-- ============================================================

CREATE OR REPLACE FUNCTION public.respond_to_match(p_match_id uuid, p_response text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_request_id uuid;
  v_request_status text;
  v_match_status text;
BEGIN
  -- Caller authentication
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Input validation (hardened against SQL NULL three-valued logic)
  IF p_match_id IS NULL THEN
    RAISE EXCEPTION 'Match ID is required';
  END IF;

  IF p_response IS NULL OR p_response NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Invalid response';
  END IF;

  -- Step 1: Snapshot lookup of parent request_id and donor ownership (non-locking read)
  SELECT m.request_id, m.response_status
    INTO v_request_id, v_match_status
  FROM public.matches m
  WHERE m.id = p_match_id
    AND m.donor_id = auth.uid();

  IF v_request_id IS NULL OR v_match_status IS NULL OR v_match_status <> 'pending' THEN
    RAISE EXCEPTION 'Match not found or not actionable';
  END IF;

  -- Step 2: PARENT-FIRST LOCK: Lock parent request row FIRST
  SELECT r.status INTO v_request_status
  FROM public.requests r
  WHERE r.id = v_request_id
  FOR UPDATE;

  IF v_request_status IS NULL THEN
    RAISE EXCEPTION 'Request not found';
  END IF;

  -- Step 3: CHILD-SECOND LOCK: Lock match row SECOND and re-verify state under lock
  SELECT m.response_status INTO v_match_status
  FROM public.matches m
  WHERE m.id = p_match_id
    AND m.donor_id = auth.uid()
  FOR UPDATE;

  IF v_match_status IS NULL OR v_match_status <> 'pending' THEN
    RAISE EXCEPTION 'Match not found or not actionable';
  END IF;

  -- Step 4: Business logic guards under lock (MED-5: resolved requests cannot be reopened)
  IF v_request_status IS NULL OR v_request_status IN ('fulfilled', 'cancelled') THEN
    RAISE EXCEPTION 'Request is already resolved; responses are closed';
  END IF;

  -- Only one donor may accept; 'matched' already has an accepted donor
  IF p_response = 'accepted' AND (v_request_status IS NULL OR v_request_status <> 'open') THEN
    RAISE EXCEPTION 'Request is no longer open for new acceptances';
  END IF;

  -- Step 5: Apply state transitions
  UPDATE public.matches
     SET response_status = p_response,
         responded_at = pg_catalog.now()
   WHERE id = p_match_id;

  IF p_response = 'accepted' THEN
    UPDATE public.requests
       SET status = 'matched'
     WHERE id = v_request_id;

    -- Invalidate all other pending sibling matches on this request
    UPDATE public.matches
       SET response_status = 'no_response',
           responded_at = pg_catalog.now()
     WHERE request_id = v_request_id
       AND id <> p_match_id
       AND response_status = 'pending';
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.respond_to_match(uuid, text) FROM public;
REVOKE EXECUTE ON FUNCTION public.respond_to_match(uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.respond_to_match(uuid, text) TO authenticated;

