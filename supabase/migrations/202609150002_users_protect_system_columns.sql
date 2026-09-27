-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 2/10
-- USERS TABLE: Prevent self-escalation & client INSERT/UPDATE of system columns
-- Addresses: CRIT-1 (role self-escalation)
-- ============================================================
-- Strategy: BEFORE INSERT OR UPDATE trigger (SECURITY DEFINER)
--   * Client paths (anon/authenticated) may NOT INSERT users at all
--     → profiles created exclusively by handle_new_user trigger
--   * Client UPDATEs may only touch: name, phone, city
--   * Protected: id, role, email, created_at
--   * Privileged paths (postgres, service_role, supabase_admin) exempt
-- ============================================================

DROP TRIGGER IF EXISTS trg_users_protect_system_columns ON public.users;

CREATE OR REPLACE FUNCTION public.users_protect_system_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Privileged paths are exempt (handle_new_user, admin functions, service role)
  IF current_user IN ('postgres', 'service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  -- Clients cannot INSERT users directly; handle_new_user creates the row
  IF tg_op = 'INSERT' THEN
    RAISE EXCEPTION 'Direct users INSERT is not allowed; profiles are created by the account-creation trigger';
  END IF;

  -- UPDATE path: protect identity / security / system columns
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

-- Note: The pre-existing UPDATE policy "Users can update own record"
-- (id = auth.uid()) still governs WHICH row is visible/updatable;
-- this trigger governs WHICH columns a client may touch.
-- name / phone / city remain editable → ProfileEditModal.