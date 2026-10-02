-- ============================================================
-- SECURITY FIX — CRIT-1: users role self-escalation
-- ============================================================
-- Vulnerability:
--   public.users UPDATE policy "Users can update own record" guards
--   rows with (id = auth.uid()) but places NO restriction on WHICH
--   columns may change. The role CHECK constraint even permits
--   'super_admin'. A donor/requester could run
--     UPDATE public.users SET role='super_admin' WHERE id=auth.uid();
--   and, because get_my_role() reads this column, instantly gain every
--   super_admin RLS policy (read all users/requests, ALL on blood_banks,
--   ALL on blood_camps, all registrations).
--
-- Fix strategy (BEFORE INSERT OR UPDATE trigger, defense-in-depth on
-- top of RLS):
--   * Client paths (anon/authenticated) may NOT INSERT a users row at
--     all — profile rows are created exclusively by the account-creation
--     trigger handle_new_user (a SECURITY DEFINER function running as
--     the table owner).
--   * Client UPDATEs may only touch non-system columns (name, phone,
--     city). id, role, email and created_at are system-managed and any
--     change raises an exception.
--   * Privileged DB roles (postgres / service_role / supabase_admin)
--     are exempt, so the authorized admin/service path can still manage
--     roles. Future admin flows MUST go through the service role or a
--     SECURITY DEFINER admin function, never a client UPDATE.
--
-- NON-DESTRUCTIVE: no data is rewritten; existing rows are untouched.
-- Existing RLS policies are left in place (this trigger neutralizes the
-- UPDATE hole; policies governing row visibility are unchanged).
-- ============================================================

DROP TRIGGER IF EXISTS trg_users_protect_system_columns ON public.users;

CREATE OR REPLACE FUNCTION public.users_protect_system_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- System / admin paths (SECURITY DEFINER functions owned by the table
  -- owner, or direct service-role work) are exempt.
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  -- Client accounts are created by handle_new_user (auth-users trigger).
  IF tg_op = 'INSERT' THEN
    RAISE EXCEPTION 'Direct users INSERT is not allowed; profiles are created by the account-creation trigger';
  END IF;

  -- UPDATE path: protect identity / security / system columns.
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Protected column change is not allowed: users.id, users.role, users.email, users.created_at are system-managed';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_protect_system_columns
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.users_protect_system_columns();

-- ============================================================
-- Notes:
--   * The pre-existing UPDATE policy "Users can update own record"
--     (id = auth.uid()) still governs WHICH row is visible/updatable;
--     this trigger governs WHICH columns a client may touch.
--   * name / phone / city remain editable → ProfileEditModal
--     (phone, city) and member-login profile fields keep working.
-- ============================================================