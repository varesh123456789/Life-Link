-- ============================================================
-- SECURITY FIX — MED-5: accept-after-resolved request corruption
-- ============================================================
-- Vulnerability:
--   respond_to_match selected the match for UPDATE only on
--     id = p_match_id AND donor_id = auth.uid() AND response_status='pending'
--   and never inspected the PARENT request status. If a pending match
--   survived on a request that had become fulfilled/cancelled (reachable
--   via the former mark_donation_outcome which left other pending
--   matches in place, or via requester cancellation), a donor accepting
--   it would set requests.status='matched' — flipping a closed request
--   back open and re-presenting an already-resolved request to donors.
--
-- Fix strategy (rewrite respond_to_match, SECURITY DEFINER):
--   * Lock BOTH the match row and its request row (FOR UPDATE OF m, r)
--     so two concurrent responses serialize: the second sees the updated
--     request status and is rejected.
--   * A request whose status is 'fulfilled' or 'cancelled' rejects ALL
--     further responses.
--   * Accepting additionally requires request status 'open' — a request
--     already in 'matched' already has an accepted donor, so a
--     second/lingering accept is impossible.
--
-- NON-DESTRUCTIVE: no data rewritten; match/request semantics preserved
-- for the legitimate single-accept flow.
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

  -- The match must belong to the calling donor and still be pending; lock
  -- the match and its request so state transitions are atomic.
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

  -- MED-5: a resolved request can never be reopened via a response.
  IF v_request_status IN ('fulfilled', 'cancelled') THEN
    RAISE EXCEPTION 'Request is already resolved; responses are closed';
  END IF;

  -- Only one donor may accept a request; 'matched' already has one.
  IF p_response = 'accepted' AND v_request_status <> 'open' THEN
    RAISE EXCEPTION 'Request is no longer open for new acceptances';
  END IF;

  UPDATE public.matches
     SET response_status = p_response, responded_at = now()
   WHERE id = p_match_id;

  IF p_response = 'accepted' THEN
    UPDATE public.requests SET status = 'matched' WHERE id = v_request_id;
    UPDATE public.matches
       SET response_status = 'no_response', responded_at = now()
     WHERE request_id = v_request_id
       AND id <> p_match_id
       AND response_status = 'pending';
  END IF;
END;
$$;

-- ============================================================
-- Notes:
--   * DonorDashboardPage shows only pending matches and calls
--     respond_to_match with 'accepted' / 'declined' — unchanged.
--   * Decline on an open request is still permitted and leaves the
--     request open (behaviour preserved).
--   * Existing grants preserved on CREATE OR REPLACE (same OID).
-- ============================================================