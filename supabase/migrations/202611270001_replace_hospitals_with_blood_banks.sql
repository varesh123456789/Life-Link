-- Migration: 202611270001_replace_hospitals_with_blood_banks.sql
-- Rewires all remaining Postgres functions from removed legacy `public.hospitals`
-- onto `public.blood_banks`, and aligns `handle_new_user()` without `hospital_admin`.

BEGIN;

-- 1. Rewire get_public_stats() to count verified blood_banks
CREATE OR REPLACE FUNCTION public.get_public_stats()
 RETURNS TABLE(verified_hospitals bigint, registered_donors bigint, total_requests bigint, requests_fulfilled bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    (SELECT COUNT(*) FROM public.blood_banks WHERE verified = true),
    (SELECT COUNT(*) FROM public.donor_profiles),
    (SELECT COUNT(*) FROM public.requests),
    (SELECT COUNT(*) FROM public.requests WHERE status = 'fulfilled');
$function$;

-- 2. Rewire run_matching(uuid, uuid) to read city from public.blood_banks
CREATE OR REPLACE FUNCTION public.run_matching(p_request_id uuid, p_exclude_donor uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_blood_group TEXT;
  v_hospital_city TEXT;
  v_urgency TEXT;
  v_urgency_score NUMERIC;
  v_count INTEGER := 0;
BEGIN
  SELECT r.blood_group, r.urgency_level, COALESCE(bb.city, '')
  INTO v_blood_group, v_urgency, v_hospital_city
  FROM public.requests r
  LEFT JOIN public.blood_banks bb ON bb.id = r.hospital_id
  WHERE r.id = p_request_id;

  IF v_blood_group IS NULL THEN
    RETURN 0;
  END IF;

  v_urgency_score := CASE v_urgency
    WHEN 'critical' THEN 100 WHEN 'high' THEN 70 ELSE 40 END;

  INSERT INTO public.matches (request_id, donor_id, match_score, response_status)
  SELECT
    p_request_id,
    dp.user_id,
    ROUND(
      (v_urgency_score * 0.40) +
      ((CASE WHEN lower(trim(COALESCE(u.city, ''))) = lower(trim(v_hospital_city)) AND v_hospital_city <> '' THEN 100 ELSE 40 END) * 0.30) +
      (dp.reliability_score * 0.30)
    , 2) AS score,
    'pending'
  FROM public.donor_profiles dp
  JOIN public.users u ON u.id = dp.user_id
  WHERE dp.blood_group = v_blood_group
    AND dp.availability = true
    AND (dp.last_donation_date IS NULL OR dp.last_donation_date <= CURRENT_DATE - INTERVAL '90 days')
    AND (p_exclude_donor IS NULL OR dp.user_id != p_exclude_donor)
    AND dp.user_id NOT IN (SELECT donor_id FROM public.matches WHERE request_id = p_request_id)
  ORDER BY score DESC
  LIMIT 5;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

-- 3. Rewire create_blood_request(...) to validate p_hospital_id against public.blood_banks
CREATE OR REPLACE FUNCTION public.create_blood_request(
  p_hospital_id uuid,
  p_blood_group text,
  p_units integer,
  p_urgency text,
  p_note text DEFAULT NULL::text
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_request_id UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'requester') THEN
    RAISE EXCEPTION 'Only requesters can create blood requests';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.blood_banks WHERE id = p_hospital_id AND verified = true) THEN
    RAISE EXCEPTION 'Selected blood bank or hospital must be verified';
  END IF;

  INSERT INTO public.requests (requester_id, hospital_id, blood_group, units_required, urgency_level, note)
  VALUES (auth.uid(), p_hospital_id, upper(p_blood_group), p_units, lower(p_urgency), p_note)
  RETURNING id INTO v_request_id;

  PERFORM public.run_matching(v_request_id);

  RETURN v_request_id;
END;
$function$;

-- 4. Update handle_new_user() to remove hospital_admin branch & harden signup role assignment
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
  IF role_val NOT IN ('donor', 'requester') THEN
    role_val := 'requester';
  END IF;

  BEGIN
    INSERT INTO public.users (id, name, email, role, phone, city)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'name', ''),
      NEW.email,
      role_val,
      NEW.raw_user_meta_data->>'phone',
      NEW.raw_user_meta_data->>'city'
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'handle_new_user: users insert failed for %: %', NEW.id, SQLERRM;
  END;

  IF role_val = 'donor' THEN
    BEGIN
      blood_val := upper(trim(COALESCE(NEW.raw_user_meta_data->>'blood_group', 'O+')));
      IF blood_val NOT IN ('A+','A-','B+','B-','AB+','AB-','O+','O-') THEN
        blood_val := 'O+';
      END IF;

      BEGIN
        dob_val := NULLIF(NEW.raw_user_meta_data->>'date_of_birth', '')::date;
      EXCEPTION WHEN OTHERS THEN
        dob_val := NULL;
      END;
      IF dob_val IS NULL OR dob_val > current_date THEN
        dob_val := current_date - INTERVAL '18 years';
      END IF;

      BEGIN
        last_donation_val := NULLIF(NEW.raw_user_meta_data->>'last_donation_date', '')::date;
      EXCEPTION WHEN OTHERS THEN
        last_donation_val := NULL;
      END;
      IF last_donation_val IS NOT NULL AND last_donation_val > current_date THEN
        last_donation_val := NULL;
      END IF;

      INSERT INTO public.donor_profiles (user_id, blood_group, date_of_birth, last_donation_date, reliability_score, availability)
      VALUES (NEW.id, blood_val, dob_val, last_donation_val, 50, true);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'handle_new_user: donor_profiles insert failed for %: %', NEW.id, SQLERRM;
    END;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5. Preserve security_definer function execute grants
REVOKE EXECUTE ON FUNCTION public.create_blood_request(uuid, text, integer, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.run_matching(uuid, uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.create_blood_request(uuid, text, integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_stats() TO anon, authenticated;

COMMIT;
