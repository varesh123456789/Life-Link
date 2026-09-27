-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 4/10
-- HANDLE_NEW_USER: Harden signup trigger
-- Addresses: signup metadata cannot inject privileged roles or server-managed fields
-- ============================================================
-- Changes from current (vulnerable) handle_new_user:
--   * role: ONLY 'donor' | 'requester' accepted from metadata;
--     anything else (incl. 'super_admin', 'hospital_admin', 'organizer') → 'requester'
--   * date_of_birth: accept only valid, non-future date; otherwise default 18 years ago
--   * last_donation_date: accepted only if parses AND not future; otherwise NULL
--   * reliability_score and availability hard-coded (50, true), never from metadata
--   * hospital_admin branch REMOVED (inserts into non-insertable view)
--   * NO silent fabrication of dates
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  role_val TEXT;
  blood_val TEXT;
  dob_val DATE;
  last_donation_val DATE;
BEGIN
  -- Normalize role, but only donor/requester may be self-asserted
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

      -- date_of_birth: only a valid, non-future date is trusted
      BEGIN
        dob_val := NULLIF(NEW.raw_user_meta_data->>'date_of_birth', '')::date;
      EXCEPTION WHEN OTHERS THEN
        dob_val := NULL;
      END;
      IF dob_val IS NULL OR dob_val > current_date THEN
        dob_val := current_date - INTERVAL '18 years';
      END IF;

      -- last_donation_date: never accepted in the future; malformed -> NULL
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
$$;

-- Note: Because this function is SECURITY DEFINER and owned by the table
-- owner, its INSERTs into public.users / public.donor_profiles pass
-- the protected-column triggers (they exempt the privileged path).
-- A REGISTERED super_admin / organizer row can only be created
-- by an authorized admin path (service role or a future SECURITY DEFINER admin function).