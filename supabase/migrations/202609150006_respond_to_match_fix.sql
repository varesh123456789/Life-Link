-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 6/10
-- RESPOND_TO_MATCH: Prevent accept-after-fulfilled / accept-after-cancelled; atomic state transition
-- Addresses: MED-5
-- ============================================================
-- Requirements (reconfirmed against current match/request semantics):
--   * Lock BOTH match and parent request (FOR UPDATE OF m, r)
--   * Request must still be eligible: NOT fulfilled / NOT cancelled
--   * Accepting additionally requires request status = 'open'
--     (if already 'matched', there's already an accepted donor — second accept impossible)
--   * Response only allowed when match is 'pending'
--   * Decline permitted on open request; leave request open
-- ============================================================

CREATE OR REPLACE FUNCTION public.respond_to_match(p_match_id uuid, p_response text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request_id UUID;
  v_request_status TEXT;
BEGIN
  IF p_response NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Invalid response';
  END IF;

  -- Lock both match and parent request; select only actionable (pending) match
  SELECT m.request_id, r.status INTO v_request_id, v_request_status
  FROM public.matches m
  JOIN public.requests r ON r.id = m.request_id
  WHERE m.id = p_match_id
    AND m.donor_id = auth.uid()
    AND m.response_status = 'pending'
  FOR UPDATE OF m, r;

  IF v_request_id IS NULL THEN
    RAISE EXCEPTION 'Match not found or not actionable';
  END IF;

  -- MED-5: resolved requests can never be reopened via match response
  IF v_request_status IN ('fulfilled', 'cancelled') THEN
    RAISE EXCEPTION 'Request is already resolved; responses are closed';
  END IF;

  -- Only one donor may accept; 'matched' already has an accepted donor
  IF p_response = 'accepted' AND v_request_status <> 'open' THEN
    RAISE EXCEPTION 'Request is no longer open for new acceptances';
  END IF;

  UPDATE public.matches
     SET response_status = p_response, responded_at = now()
   WHERE id = p_match_id;

  IF p_response = 'accepted' THEN
    UPDATE public.requests SET status = 'matched' WHERE id = v_request_id;
    -- Invalidate all other pending matches on this request
    UPDATE public.matches
       SET response_status = 'no_response', responded_at = now()
     WHERE request_id = v_request_id
       AND id <> p_match_id
       AND response_status = 'pending';
  END IF;
END;
$$;