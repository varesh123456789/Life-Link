-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 5/10
-- MARK_DONATION_OUTCOME: Derive donor from accepted match; prevent arbitrary attribution, duplicates
-- Addresses: HIGH-3 (donor spoofing), MED-4 (duplicate outcome credit)
-- ============================================================
-- Requirements (reconfirmed against current schema):
--   1) Requester must own request (requester_id = auth.uid())
--   2) Request must be actionable (open / matched) — never resolved
--   3) p_donor_id must come FROM the accepted match (derived, NOT trusting client input)
--   4) Lock request and accepted match with FOR UPDATE
--   5) Idempotent — one outcome per (request_id, donor_id)
--   6) Completed: set request fulfilled, +10 reliability (cap 100), set last_donation_date = CURRENT_DATE,
--      close lingering pending matches on request
--   7) No-show: -15 reliability (floor 0), reopen request to 'open', invalidate accepted match,
--      rerun matching excluding that donor
-- ============================================================

CREATE OR REPLACE FUNCTION public.mark_donation_outcome(p_request_id uuid, p_donor_id uuid, p_outcome text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request_status TEXT;
  v_match_id UUID;
  v_derived_donor UUID;
BEGIN
  IF p_outcome NOT IN ('completed', 'no_show') THEN
    RAISE EXCEPTION 'Invalid outcome';
  END IF;

  -- 1. Requester owns request; lock request
  SELECT r.status INTO v_request_status
  FROM public.requests r
  WHERE r.id = p_request_id
    AND r.requester_id = auth.uid()
  FOR UPDATE;

  IF v_request_status IS NULL THEN
    RAISE EXCEPTION 'Not authorized for this request';
  END IF;

  -- 2. Request must still be actionable (not fulfilled/cancelled)
  IF v_request_status NOT IN ('open', 'matched') THEN
    RAISE EXCEPTION 'Request is already resolved; outcome cannot be recorded';
  END IF;

  -- 3. HIGH-3 fix: derive donor from the SINGLE accepted match on this request
  SELECT m.id, m.donor_id INTO v_match_id, v_derived_donor
  FROM public.matches m
  WHERE m.request_id = p_request_id
    AND m.response_status = 'accepted'
  FOR UPDATE OF m;

  IF v_match_id IS NULL THEN
    RAISE EXCEPTION 'No accepted match exists for this request';
  END IF;

  -- Client-supplied p_donor_id must match the derived donor (prevent arbitrary attribution)
  IF p_donor_id IS DISTINCT FROM v_derived_donor THEN
    RAISE EXCEPTION 'Donor does not match accepted match';
  END IF;

  -- 4. MED-4 fix: idempotent — prevent duplicate outcome row
  IF EXISTS (SELECT 1 FROM public.donations WHERE request_id = p_request_id AND donor_id = v_derived_donor) THEN
    RAISE EXCEPTION 'Outcome already recorded for this donation';
  END IF;

  INSERT INTO public.donations (donor_id, request_id, completion_status)
  VALUES (v_derived_donor, p_request_id, p_outcome);

  IF p_outcome = 'completed' THEN
    UPDATE public.requests SET status = 'fulfilled' WHERE id = p_request_id;

    UPDATE public.donor_profiles
       SET last_donation_date = current_date,
           reliability_score = least(100, reliability_score + 10)
     WHERE user_id = v_derived_donor;

    -- Close any lingering pending matches so donors cannot respond to fulfilled request
    UPDATE public.matches
       SET response_status = 'no_response', responded_at = now()
     WHERE request_id = p_request_id
       AND id <> v_match_id
       AND response_status = 'pending';
  ELSE
    -- no_show
    UPDATE public.donor_profiles
       SET reliability_score = greatest(0, reliability_score - 15)
     WHERE user_id = v_derived_donor;

    UPDATE public.requests SET status = 'open' WHERE id = p_request_id;

    -- Invalidate the no_show donor's accepted match so it can't be reused
    UPDATE public.matches
       SET response_status = 'no_response', responded_at = now()
     WHERE id = v_match_id;

    PERFORM public.run_matching(p_request_id, v_derived_donor);
  END IF;
END;
$$;