-- Migration: 202612140001_fix_matching_rls_and_guards.sql
-- Consolidates schema reproducibility + clinical matching + security hardening:
--   #1 Component-aware compatible donor matching (Whole Blood vs Packed Red Blood Cells) with exact-match ranking priority
--   #2 Local city/district proximity filter in run_matching (prevents cross-state matches)
--   #4 Reconciles missing requests/matches columns & RLS policies in versioned migrations
--   #6 Removes silent 'O+' and age-18 defaults from handle_new_user() on donor signups
--   #7 Adds active-request cap & cooldown rate limit in create_blood_request()
--   Privacy: Ensures donor contact (public.users phone) is readable by a requester ONLY after match acceptance

BEGIN;

-- ============================================================
-- 1. Reconcile requests & matches columns cleanly (for fresh rebuilds & live DB)
-- ============================================================
ALTER TABLE public.requests
  ADD COLUMN IF NOT EXISTS hospital_id uuid REFERENCES public.blood_banks(id),
  ADD COLUMN IF NOT EXISTS units_required integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS urgency_level text DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS note text,
  ADD COLUMN IF NOT EXISTS component text NOT NULL DEFAULT 'whole_blood';

ALTER TABLE public.requests DROP CONSTRAINT IF EXISTS requests_component_check;
ALTER TABLE public.requests ADD CONSTRAINT requests_component_check
  CHECK (component IN ('whole_blood', 'packed_red_cells'));

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS match_score numeric DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_requests_requester_status_created
  ON public.requests(requester_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_matches_request_status
  ON public.matches(request_id, response_status);

-- ============================================================
-- 2. Reconcile requests, matches, donor_profiles & users RLS
--    Guarantees donor phone is visible to requesters ONLY after response_status = 'accepted'
-- ============================================================
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donor_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- RLS helper functions (SECURITY DEFINER breaks circular RLS cycles across requests <-> matches <-> users)
CREATE OR REPLACE FUNCTION public.donor_match_exists(p_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.matches
    WHERE request_id = p_request_id
      AND donor_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_my_request(p_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.requests
    WHERE id = p_request_id
      AND requester_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.requester_has_accepted_donor(p_donor_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.matches m
    JOIN public.requests r ON r.id = m.request_id
    WHERE m.donor_id = p_donor_id
      AND r.requester_id = auth.uid()
      AND m.response_status = 'accepted'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.donor_match_exists(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.donor_match_exists(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_my_request(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.is_my_request(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.requester_has_accepted_donor(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.requester_has_accepted_donor(uuid) TO authenticated;

-- Requests policies
DROP POLICY IF EXISTS "requests_requester_select" ON public.requests;
CREATE POLICY "requests_requester_select" ON public.requests
  FOR SELECT TO authenticated
  USING (requester_id = auth.uid());

DROP POLICY IF EXISTS "requests_donor_matched_select" ON public.requests;
CREATE POLICY "requests_donor_matched_select" ON public.requests
  FOR SELECT TO authenticated
  USING (public.donor_match_exists(id));

-- Matches policies (read-only to involved donor/requester/admin; writes go via SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "matches_donor_select" ON public.matches;
CREATE POLICY "matches_donor_select" ON public.matches
  FOR SELECT TO authenticated
  USING (donor_id = auth.uid());

DROP POLICY IF EXISTS "matches_requester_select" ON public.matches;
CREATE POLICY "matches_requester_select" ON public.matches
  FOR SELECT TO authenticated
  USING (public.is_my_request(request_id));

DROP POLICY IF EXISTS "matches_admin_select" ON public.matches;
CREATE POLICY "matches_admin_select" ON public.matches
  FOR SELECT TO authenticated
  USING (public.get_my_role() = 'admin');

-- Donor profiles policies (own + accepted match reliability visibility + admin)
DROP POLICY IF EXISTS "donor_profiles_select_own" ON public.donor_profiles;
CREATE POLICY "donor_profiles_select_own" ON public.donor_profiles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "donor_profiles_update_own" ON public.donor_profiles;
CREATE POLICY "donor_profiles_update_own" ON public.donor_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "donor_profiles_select_requester_accepted" ON public.donor_profiles;
CREATE POLICY "donor_profiles_select_requester_accepted" ON public.donor_profiles
  FOR SELECT TO authenticated
  USING (public.requester_has_accepted_donor(user_id));

DROP POLICY IF EXISTS "donor_profiles_admin_select" ON public.donor_profiles;
CREATE POLICY "donor_profiles_admin_select" ON public.donor_profiles
  FOR SELECT TO authenticated
  USING (public.get_my_role() = 'admin');

-- Users policy: drop any overly broad donor-select policy and expose donor contact ONLY once match is accepted
DROP POLICY IF EXISTS "users_select_matched_donor" ON public.users;
DROP POLICY IF EXISTS "users_select_requester_matched" ON public.users;
DROP POLICY IF EXISTS "users_select_accepted_donor_for_requester" ON public.users;
CREATE POLICY "users_select_accepted_donor_for_requester" ON public.users
  FOR SELECT TO authenticated
  USING (public.requester_has_accepted_donor(id));

-- ============================================================
-- 3. Component-aware & location-bounded run_matching(uuid, uuid)
--    - packed_red_cells: RBC cross-ABO + Rh compatibility
--    - whole_blood: ABO-identical (Rh- donor allowed for Rh+ patient)
--    - Exact blood-group matches always rank ahead of cross-compatible matches
--    - Enforces hospital city or district proximity (no far-away cross-state matches)
-- ============================================================
CREATE OR REPLACE FUNCTION public.run_matching(
  p_request_id uuid,
  p_exclude_donor uuid DEFAULT NULL::uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_blood_group TEXT;
  v_component TEXT;
  v_hospital_city TEXT;
  v_hospital_district TEXT;
  v_urgency TEXT;
  v_urgency_score NUMERIC;
  v_norm_hosp_city TEXT;
  v_norm_hosp_dist TEXT;
  v_compat_groups TEXT[];
  v_count INTEGER := 0;
BEGIN
  SELECT
    upper(trim(r.blood_group)),
    COALESCE(NULLIF(lower(trim(r.component)), ''), 'whole_blood'),
    lower(trim(COALESCE(r.urgency_level, 'normal'))),
    COALESCE(bb.city, ''),
    COALESCE(bb.district, '')
  INTO
    v_blood_group,
    v_component,
    v_urgency,
    v_hospital_city,
    v_hospital_district
  FROM public.requests r
  LEFT JOIN public.blood_banks bb ON bb.id = r.hospital_id
  WHERE r.id = p_request_id;

  IF v_blood_group IS NULL THEN
    RETURN 0;
  END IF;

  IF v_component = 'packed_red_cells' THEN
    v_compat_groups := CASE v_blood_group
      WHEN 'O-'  THEN ARRAY['O-']
      WHEN 'O+'  THEN ARRAY['O+', 'O-']
      WHEN 'A-'  THEN ARRAY['A-', 'O-']
      WHEN 'A+'  THEN ARRAY['A+', 'A-', 'O+', 'O-']
      WHEN 'B-'  THEN ARRAY['B-', 'O-']
      WHEN 'B+'  THEN ARRAY['B+', 'B-', 'O+', 'O-']
      WHEN 'AB-' THEN ARRAY['AB-', 'A-', 'B-', 'O-']
      WHEN 'AB+' THEN ARRAY['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-']
      ELSE ARRAY[v_blood_group]
    END;
  ELSE
    -- Whole blood contains donor plasma; require ABO-identical matching (Rh- allowed for Rh+ patient)
    v_compat_groups := CASE v_blood_group
      WHEN 'O-'  THEN ARRAY['O-']
      WHEN 'O+'  THEN ARRAY['O+', 'O-']
      WHEN 'A-'  THEN ARRAY['A-']
      WHEN 'A+'  THEN ARRAY['A+', 'A-']
      WHEN 'B-'  THEN ARRAY['B-']
      WHEN 'B+'  THEN ARRAY['B+', 'B-']
      WHEN 'AB-' THEN ARRAY['AB-']
      WHEN 'AB+' THEN ARRAY['AB+', 'AB-']
      ELSE ARRAY[v_blood_group]
    END;
  END IF;

  v_urgency_score := CASE v_urgency
    WHEN 'critical' THEN 100 WHEN 'high' THEN 70 ELSE 40 END;

  v_norm_hosp_city := lower(regexp_replace(trim(v_hospital_city), '[-_\s]+', ' ', 'g'));
  v_norm_hosp_dist := lower(regexp_replace(trim(v_hospital_district), '[-_\s]+', ' ', 'g'));

  INSERT INTO public.matches (request_id, donor_id, match_score, response_status)
  SELECT
    p_request_id,
    dp.user_id,
    ROUND(
      (v_urgency_score * 0.35) +
      ((CASE
        WHEN v_norm_hosp_city <> '' AND lower(regexp_replace(trim(COALESCE(u.city, '')), '[-_\s]+', ' ', 'g')) = v_norm_hosp_city THEN 100
        WHEN v_norm_hosp_city <> '' AND length(v_norm_hosp_city) >= 5 AND position(v_norm_hosp_city IN lower(regexp_replace(trim(COALESCE(u.city, '')), '[-_\s]+', ' ', 'g'))) > 0 THEN 95
        ELSE 70
      END) * 0.30) +
      (LEAST(GREATEST(COALESCE(dp.reliability_score, 50), 0), 100) * 0.25) +
      ((CASE WHEN dp.blood_group = v_blood_group THEN 100 ELSE 50 END) * 0.10)
    , 2) AS score,
    'pending'
  FROM public.donor_profiles dp
  JOIN public.users u ON u.id = dp.user_id
  WHERE dp.blood_group = ANY(v_compat_groups)
    AND dp.availability = true
    AND (dp.last_donation_date IS NULL OR dp.last_donation_date <= CURRENT_DATE - INTERVAL '90 days')
    AND (p_exclude_donor IS NULL OR dp.user_id != p_exclude_donor)
    AND dp.user_id NOT IN (SELECT m.donor_id FROM public.matches m WHERE m.request_id = p_request_id)
    AND (
      (v_norm_hosp_city = '' AND v_norm_hosp_dist = '')
      OR (
        lower(regexp_replace(trim(COALESCE(u.city, '')), '[-_\s]+', ' ', 'g')) <> ''
        AND (
          (v_norm_hosp_city <> '' AND (
            lower(regexp_replace(trim(u.city), '[-_\s]+', ' ', 'g')) = v_norm_hosp_city
            OR (length(v_norm_hosp_city) >= 5 AND position(v_norm_hosp_city IN lower(regexp_replace(trim(u.city), '[-_\s]+', ' ', 'g'))) > 0)
            OR (length(trim(u.city)) >= 5 AND position(lower(regexp_replace(trim(u.city), '[-_\s]+', ' ', 'g')) IN v_norm_hosp_city) > 0)
          ))
          OR (v_norm_hosp_dist <> '' AND (
            lower(regexp_replace(trim(u.city), '[-_\s]+', ' ', 'g')) = v_norm_hosp_dist
            OR (length(v_norm_hosp_dist) >= 5 AND position(v_norm_hosp_dist IN lower(regexp_replace(trim(u.city), '[-_\s]+', ' ', 'g'))) > 0)
            OR (length(trim(u.city)) >= 5 AND position(lower(regexp_replace(trim(u.city), '[-_\s]+', ' ', 'g')) IN v_norm_hosp_dist) > 0)
          ))
        )
      )
    )
  ORDER BY (dp.blood_group = v_blood_group) DESC, score DESC
  LIMIT 5;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.run_matching(uuid, uuid) FROM anon, public;

-- ============================================================
-- 4. Update create_blood_request() with p_component + per-requester rate/active-cap guards
-- ============================================================
DROP FUNCTION IF EXISTS public.create_blood_request(uuid, text, integer, text, text);
DROP FUNCTION IF EXISTS public.create_blood_request(uuid, text, integer, text, text, text);

CREATE OR REPLACE FUNCTION public.create_blood_request(
  p_hospital_id uuid,
  p_blood_group text,
  p_units integer,
  p_urgency text,
  p_note text DEFAULT NULL::text,
  p_component text DEFAULT 'whole_blood'::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_request_id UUID;
  v_blood_group TEXT;
  v_urgency TEXT;
  v_component TEXT;
  v_active_count INTEGER;
  v_recent_created timestamptz;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'requester') THEN
    RAISE EXCEPTION 'Only requesters can create blood requests';
  END IF;

  v_blood_group := upper(trim(COALESCE(p_blood_group, '')));
  IF v_blood_group NOT IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') THEN
    RAISE EXCEPTION 'Invalid blood group specified';
  END IF;

  IF p_units IS NULL OR p_units < 1 OR p_units > 20 THEN
    RAISE EXCEPTION 'Units required must be between 1 and 20';
  END IF;

  v_urgency := lower(trim(COALESCE(p_urgency, '')));
  IF v_urgency NOT IN ('normal', 'high', 'critical') THEN
    RAISE EXCEPTION 'Invalid urgency level';
  END IF;

  v_component := lower(trim(COALESCE(p_component, 'whole_blood')));
  IF v_component NOT IN ('whole_blood', 'packed_red_cells') THEN
    RAISE EXCEPTION 'Invalid blood component specified';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.blood_banks WHERE id = p_hospital_id AND verified = true) THEN
    RAISE EXCEPTION 'Selected blood bank or hospital must be verified';
  END IF;

  -- Abuse guard #7: cap concurrent open/matched requests & add 60s submission cooldown
  SELECT COUNT(*), MAX(created_at)
  INTO v_active_count, v_recent_created
  FROM public.requests
  WHERE requester_id = auth.uid()
    AND status IN ('open', 'matched');

  IF v_active_count >= 5 THEN
    RAISE EXCEPTION 'Maximum of 5 active emergency requisitions allowed per account';
  END IF;

  IF v_recent_created IS NOT NULL AND v_recent_created > now() - interval '60 seconds' THEN
    RAISE EXCEPTION 'Please wait at least 60 seconds before broadcasting another requisition';
  END IF;

  INSERT INTO public.requests (
    requester_id,
    hospital_id,
    blood_group,
    component,
    units_required,
    urgency_level,
    note
  )
  VALUES (
    auth.uid(),
    p_hospital_id,
    v_blood_group,
    v_component,
    p_units,
    v_urgency,
    p_note
  )
  RETURNING id INTO v_request_id;

  PERFORM public.run_matching(v_request_id);

  RETURN v_request_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.create_blood_request(uuid, text, integer, text, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.create_blood_request(uuid, text, integer, text, text, text) TO authenticated;

-- ============================================================
-- 5. Harden handle_new_user(): remove unsafe silent 'O+' and age-18 defaults
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  role_val TEXT;
  blood_val TEXT;
  dob_val DATE;
  last_donation_val DATE;
BEGIN
  role_val := lower(trim(COALESCE(NEW.raw_user_meta_data->>'role', 'requester')));
  role_val := replace(replace(role_val, ' ', '_'), '-', '_');
  IF role_val NOT IN ('donor', 'requester', 'organizer') THEN
    RAISE WARNING 'handle_new_user: normalizing unknown signup role % to requester for %', role_val, NEW.id;
    role_val := 'requester';
  END IF;

  IF role_val = 'donor' THEN
    blood_val := upper(trim(COALESCE(NEW.raw_user_meta_data->>'blood_group', '')));
    IF blood_val NOT IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-') THEN
      RAISE EXCEPTION 'Valid donor blood_group is required (A+, A-, B+, B-, AB+, AB-, O+, O-)';
    END IF;

    BEGIN
      dob_val := NULLIF(NEW.raw_user_meta_data->>'date_of_birth', '')::date;
    EXCEPTION WHEN OTHERS THEN
      dob_val := NULL;
    END;

    IF dob_val IS NULL
      OR dob_val > current_date
      OR dob_val > (current_date - INTERVAL '18 years')::date
      OR dob_val < (current_date - INTERVAL '100 years')::date
    THEN
      RAISE EXCEPTION 'Valid donor date_of_birth (age 18 to 100 years) is required';
    END IF;

    BEGIN
      last_donation_val := NULLIF(NEW.raw_user_meta_data->>'last_donation_date', '')::date;
    EXCEPTION WHEN OTHERS THEN
      last_donation_val := NULL;
    END;
    IF last_donation_val IS NOT NULL AND last_donation_val > current_date THEN
      last_donation_val := NULL;
    END IF;
  END IF;

  INSERT INTO public.users (id, name, email, role, phone, city)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', ''),
    NEW.email,
    role_val,
    NEW.raw_user_meta_data->>'phone',
    NEW.raw_user_meta_data->>'city'
  );

  IF role_val = 'donor' THEN
    INSERT INTO public.donor_profiles (user_id, blood_group, date_of_birth, last_donation_date, reliability_score, availability)
    VALUES (NEW.id, blood_val, dob_val, last_donation_val, 50, true);
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;
