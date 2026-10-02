-- ============================================================
-- SECURITY FIX — HIGH-3 + MED-4: mark_donation_outcome donor
-- spoofing and duplicate-outcome credit inflation
-- ============================================================
-- Vulnerabilities:
--   HIGH-3: mark_donation_outcome validated ONLY that the caller owns
--   the request. The client-supplied p_donor_id was trusted — a
--   requester could award +10 reliability / set last_donation_date (or
--   -15 on no_show) to ANY donor UUID, and mark a request fulfilled
--   against a donor who never accepted.
--   MED-4: repeated calls for the same (request, donor) created
--   duplicate donations rows and re-applied the reliability delta each
--   time (bounded only by the 0..100 CHECK).
--
-- Fix strategy:
--   1) Schema-level uniqueness is handled in the companion migration
--      fix_donation_outcome_unique_constraint.sql (a UNIQUE constraint on
--      donations(request_id, donor_id) so a second outcome row for the same
--      donation is structurally impossible). It is deliberately a SEPARATE
--      file: if any duplicate rows already exist it will refuse to apply
--      (fail loudly, never silently repair) WITHOUT blocking this function
--      fix, which already enforces idempotency itself.
--   2) Function rewrite (SECURITY DEFINER):
--        . requester must own the request (request row locked);
--        . request must still be actionable (open/matched);
--        . p_donor_id must come from the ACCEPTED match on that request
--          (match row locked);
--        . an existing donations row for (request_id, donor_id) raises
--          (idempotent — no duplicate credit);
--        . completed: fulfill request, +10 reliability (capped 100),
--          set last_donation_date = CURRENT_DATE, and close any other
--          lingering pending matches on the request;
--        . no_show: -15 reliability (floored 0), reopen request to
--          'open', invalidate the no_show donor's accepted match, and
--          re-run matching excluding that donor.
--
-- NON-DESTRUCTIVE: no data rewritten.
-- ============================================================

-- ---- Rewrite mark_donation_outcome ---------------------------------------
CREATE OR REPLACE FUNCTION public.mark_donation_outcome(p_request_id uuid, p_donor_id uuid, p_outcome text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_request_status TEXT;
  v_match_id UUID;
BEGIN
  IF p_outcome NOT IN ('completed', 'no_show') THEN
    RAISE EXCEPTION 'Invalid outcome';
  END IF;

  -- Requester must own the request; lock the request row to serialize with
  -- respond_to_match / re-matching so the status cannot change underneath us.
  SELECT r.status INTO v_request_status
  FROM public.requests r
  WHERE r.id = p_request_id
    AND r.requester_id = auth.uid()
  FOR UPDATE;

  IF v_request_status IS NULL THEN
    RAISE EXCEPTION 'Not authorized for this request';
  END IF;

  -- A resolved request can never be re-outcomed (MED-5 family).
  IF v_request_status NOT IN ('open', 'matched') THEN
    RAISE EXCEPTION 'Request is already resolved; outcome cannot be recorded';
  END IF;

  -- HIGH-3 fix: p_donor_id must be the donor of the ACCEPTED match on this
  -- request. Arbitrary donor UUIDs are rejected.
  SELECT m.id INTO v_match_id
  FROM public.matches m
  WHERE m.request_id = p_request_id
    AND m.donor_id = p_donor_id
    AND m.response_status = 'accepted'
  FOR UPDATE OF m;

  IF v_match_id IS NULL THEN
    RAISE EXCEPTION 'No accepted match exists for this donor on this request';
  END IF;

  -- MED-4 fix: idempotent — one outcome per (request, donor).
  IF EXISTS (SELECT 1 FROM public.donations WHERE request_id = p_request_id AND donor_id = p_donor_id) THEN
    RAISE EXCEPTION 'Outcome already recorded for this donation';
  END IF;

  INSERT INTO public.donations (donor_id, request_id, completion_status)
  VALUES (p_donor_id, p_request_id, p_outcome);

  IF p_outcome = 'completed' THEN
    UPDATE public.requests SET status = 'fulfilled' WHERE id = p_request_id;

    UPDATE public.donor_profiles
       SET last_donation_date = current_date,
           reliability_score = least(100, reliability_score + 10)
     WHERE user_id = p_donor_id;

    -- Close any lingering pending matches on this request so donors cannot
    -- respond to a now-fulfilled request.
    UPDATE public.matches
       SET response_status = 'no_response', responded_at = now()
     WHERE request_id = p_request_id
       AND id <> v_match_id
       AND response_status = 'pending';
  ELSE
    UPDATE public.donor_profiles
       SET reliability_score = greatest(0, reliability_score - 15)
     WHERE user_id = p_donor_id;

    UPDATE public.requests SET status = 'open' WHERE id = p_request_id;

    -- Invalidate the no_show donor's accepted match so it can't be re-outcomed
    -- or presented again to the requester.
    UPDATE public.matches
       SET response_status = 'no_response', responded_at = now()
     WHERE id = v_match_id;

    PERFORM public.run_matching(p_request_id, p_donor_id);
  END IF;
END;
$$;

-- ============================================================
-- Notes:
--   * RequesterDashboard already only offers outcome buttons for
--     accepted matches; the accepted-match requirement therefore keeps
--     the current UI flow intact, while blocking client-side attempt to
--     name an arbitrary donor_id.
--   * Existing grants are preserved on CREATE OR REPLACE (same OID).
--   * Apply AFTER fix_users_role_self_escalation.sql is safe, but there
--     is no hard dependency: the donor_profiles UPDATE inside this
--     DEFINER function is exempt from the protected-columns trigger.
-- ============================================================