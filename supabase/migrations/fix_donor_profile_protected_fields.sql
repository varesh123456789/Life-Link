-- ============================================================
-- SECURITY FIX — CRIT-2: donor_profiles protected fields writable
-- ============================================================
-- Vulnerability:
--   public.donor_profiles UPDATE policy "Donors can update own profile"
--   guards rows with (user_id = auth.uid()) but does NOT restrict
--   columns. A donor could directly run
--     UPDATE public.donor_profiles SET reliability_score = 100 ...;
--     UPDATE public.donor_profiles SET last_donation_date = NULL ...;
--   inflating their reliability (a 0.30 weight in run_matching) and
--   clearing last_donation_date to bypass the 90-day cooldown.
--   date_of_birth and user_id are also system/identity-managed.
--
-- Fix strategy (BEFORE INSERT OR UPDATE trigger):
--   * INSERT: only permitted for privileged/system paths. A client
--     may insert ONLY a "self-heal" row with system defaults
--     (reliability_score = 50, last_donation_date NULL) — never inject
--     server-managed values.
--   * UPDATE: clients may edit ONLY blood_group and availability (the
--     exact columns the donor UI edits). Any change to user_id,
--     reliability_score, last_donation_date or date_of_birth raises.
--   * Privileged DB roles (postgres / service_role / supabase_admin)
--     are exempt, so mark_donation_outcome / handle_new_user (SECURITY
--     DEFINER, owned by the table owner) keep working.
--
-- NON-DESTRUCTIVE: no data rewritten. Existing RLS policies left in
-- place; legitimate donor editing (blood_group, availability) preserved.
-- ============================================================

DROP TRIGGER IF EXISTS trg_donor_profiles_protect_system_columns ON public.donor_profiles;

CREATE OR REPLACE FUNCTION public.donor_profiles_protect_system_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- System / admin paths are exempt.
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF tg_op = 'INSERT' THEN
    -- Allow a client to self-heal a missing profile ONLY with system defaults,
    -- so reliability / cooldown cannot be injected at creation time.
    IF NEW.reliability_score IS DISTINCT FROM 50 THEN
      RAISE EXCEPTION 'reliability_score is system-managed and cannot be set on insert';
    END IF;
    IF NEW.last_donation_date IS NOT NULL THEN
      RAISE EXCEPTION 'last_donation_date is system-managed and cannot be set on insert';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE path: donor may only edit blood_group and availability.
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

-- ============================================================
-- Notes:
--   * Availability toggle (DonorDashboardPage updates
--     donor_profiles.availability) still works: availability is NOT in
--     the protected set.
--   * ProfileEditModal edits blood_group + availability and its
--     users-side phone/city edit is covered by the users trigger
--     (fix_users_role_self_escalation.sql) allow-list.
--   * mark_donation_outcome (SECURITY DEFINER, owner = table owner)
--     still updates reliability_score / last_donation_date.
-- ============================================================