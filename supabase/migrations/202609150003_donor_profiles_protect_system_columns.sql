-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 3/10
-- DONOR_PROFILES TABLE: Prevent direct writes to reliability_score, last_donation_date, date_of_birth, user_id
-- Addresses: CRIT-2 (donor reliability manipulation, cooldown bypass)
-- ============================================================
-- Strategy: BEFORE INSERT OR UPDATE trigger (SECURITY DEFINER)
--   * INSERT: only privileged paths may insert; client "self-heal"
--     may insert ONLY with system defaults (reliability_score=50, last_donation_date=NULL)
--   * UPDATE: clients may edit ONLY blood_group and availability
--   * Protected: user_id, reliability_score, last_donation_date, date_of_birth
--   * Privileged paths (postgres, service_role, supabase_admin) exempt
-- ============================================================

DROP TRIGGER IF EXISTS trg_donor_profiles_protect_system_columns ON public.donor_profiles;

CREATE OR REPLACE FUNCTION public.donor_profiles_protect_system_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Privileged paths are exempt (mark_donation_outcome, handle_new_user)
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF tg_op = 'INSERT' THEN
    -- Allow a client to self-heal a missing profile ONLY with system defaults
    IF NEW.reliability_score IS DISTINCT FROM 50 THEN
      RAISE EXCEPTION 'reliability_score is system-managed and cannot be set on insert';
    END IF;
    IF NEW.last_donation_date IS NOT NULL THEN
      RAISE EXCEPTION 'last_donation_date is system-managed and cannot be set on insert';
    END IF;
    -- date_of_birth may be provided by handle_new_user; reject client-provided
    IF NEW.date_of_birth IS NOT NULL THEN
      RAISE EXCEPTION 'date_of_birth is system-managed and cannot be set on insert';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE path: donor may only edit blood_group and availability
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.reliability_score IS DISTINCT FROM OLD.reliability_score
     OR NEW.last_donation_date IS DISTINCT FROM OLD.last_donation_date
     OR NEW.date_of_birth IS DISTINCT FROM OLD.date_of_birth
  THEN
    RAISE EXCEPTION 'Protected donor_profile columns (user_id, reliability_score, last_donation_date, date_of_birth) are system-managed';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donor_profiles_protect_system_columns
  BEFORE INSERT OR UPDATE ON public.donor_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.donor_profiles_protect_system_columns();

-- Notes:
-- * Availability toggle (DonorDashboardPage updates donor_profiles.availability)
--   still works: availability is NOT in the protected set.
-- * ProfileEditModal edits blood_group + availability and its users-side
--   phone/city edit is covered by the users trigger (202609150002).
-- * mark_donation_outcome (SECURITY DEFINER, owner = table owner)
--   still updates reliability_score / last_donation_date.