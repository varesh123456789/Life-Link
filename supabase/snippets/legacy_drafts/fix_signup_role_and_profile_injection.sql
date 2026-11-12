-- ============================================================
-- SECURITY FIX — LOW-7 / CRIT-1(/2) auxiliary: signup metadata
-- cannot inject privileged roles or server-managed profile fields
-- ============================================================
-- Vulnerability:
--   handle_new_user (trigger on auth.users) derived role directly from
--   client metadata and treated 'super_admin' as acceptable. Any caller
--   of supabase.auth.signUp(..., options.data.role='super_admin') got a
--   real super_admin row created by the trusted system trigger. The
--   same function also blind-cast raw_user_meta_data date fields, so a
--   malformed/future last_donation_date could be written into
--   donor_profiles (cooldown skew) or a malformed DOB could abort the
--   donor_profiles insert entirely.
--
-- Fix strategy (rewrite handle_new_user, SECURITY DEFINER):
--   * role: only 'donor' | 'requester' are accepted from metadata;
--     anything else (incl. 'super_admin', 'hospital_admin') falls back
--     to 'requester'. Privileged roles are never self-assertable.
--   * date_of_birth: accept only a valid, non-future date; otherwise
--     default to 18 years ago (matches existing default behaviour).
--   * last_donation_date: accepted only if it parses AND is not in the
--     future; otherwise NULL. It remains primarily set server-side by
--     mark_donation_outcome on completion.
--   * reliability_score and availability are hard-coded (50, true) and
--     never read from metadata.
--   * The legacy 'hospital_admin' branch is removed: it inserted into
--     the public.hospitals VIEW (non-insertable) and no hospitals
--     feature exists in the current schema.
--
-- NON-DESTRUCTIVE: no data rewritten; existing rows untouched.
-- Account creation is preserved; the donor/requester registration forms
-- continue to work unchanged (their role values are in the allow-list).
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
  -- Normalize role, but only donor/requester may be self-asserted.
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

      -- date_of_birth: only a valid, non-future date is trusted.
      BEGIN
        dob_val := NULLIF(NEW.raw_user_meta_data->>'date_of_birth', '')::date;
      EXCEPTION WHEN OTHERS THEN
        dob_val := NULL;
      END;
      IF dob_val IS NULL OR dob_val > current_date THEN
        dob_val := current_date - INTERVAL '18 years';
      END IF;

      -- last_donation_date: never accepted in the future; malformed -> NULL.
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

-- ============================================================
-- Notes:
--   * Because this function is SECURITY DEFINER and owned by the table
--     owner, its INSERTs into public.users / public.donor_profiles pass
--     the protected-column triggers (they exempt the privileged path).
--   * A REGISTERED super_admin / hospital_admin row can only be created
--     by an authorized admin path (service role or a future SECURITY
--     DEFINER admin function) — never from signup metadata.
--   * Behaviour change: sending role='organizer' (never a DB role) or
--     any unknown role now yields 'requester' instead of being stored.
-- ============================================================