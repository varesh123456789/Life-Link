-- ============================================================
-- LIFELINK SECURITY REMEDIATION — Migration 10/10
-- CAMP STATUS MACHINE + DUPLICATE CREATION
-- Addresses: CAMP-5 (invalid transitions), CAMP-6 (duplicate creation)
-- ============================================================
-- Status model enforced here and by application:
--   upcoming → completed
--   upcoming → cancelled
--   completed/cancelled are terminal (no reopening unless super_admin
--   explicitly intends reopen via dedicated RPC, not implemented yet)
--   verified is orthogonal (managed by super_admin only)
-- ============================================================

-- 1. Tighten CHECK constraint to a real state machine
ALTER TABLE public.blood_camps
  DROP CONSTRAINT IF EXISTS blood_camps_status_check;

ALTER TABLE public.blood_camps
  ADD CONSTRAINT blood_camps_status_check
  CHECK (status = ANY (ARRAY['upcoming'::text, 'completed'::text, 'cancelled'::text]));

-- 2. Trigger: reject invalid status transitions server-side
DROP TRIGGER IF EXISTS trg_camp_status_machine ON public.blood_camps;

CREATE OR REPLACE FUNCTION public.camp_status_machine()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Terminal states cannot transition
  IF OLD.status IN ('completed', 'cancelled') AND NEW.status <> OLD.status THEN
    RAISE EXCEPTION 'Camp status % is terminal and cannot transition to %', OLD.status, NEW.status;
  END IF;

  -- Explicit valid transitions only
  IF OLD.status = 'upcoming' AND NEW.status NOT IN ('upcoming', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid camp status transition: upcoming → %', NEW.status;
  END IF;

  IF OLD.status = 'completed' AND NEW.status <> 'completed' THEN
    RAISE EXCEPTION 'Invalid camp status transition: completed → %', NEW.status;
  END IF;

  IF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'Invalid camp status transition: cancelled → %', NEW.status;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_camp_status_machine
  BEFORE UPDATE OF status ON public.blood_camps
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.camp_status_machine();

-- 3. Idempotency guard against duplicate camp creation:
--    (organizer_id, name, date) is sufficiently narrow for this product
--    and prevents repeated create-camp requests from creating duplicates.
--    This does NOT prevent legitimate different camps by same organizer.
DO $$
BEGIN
  -- Attempt idempotency constraint; if duplicates already exist, fail loudly
  PERFORM 1 FROM (
    SELECT organizer_id, name, date, count(*) AS n
    FROM public.blood_camps
    GROUP BY organizer_id, name, date
    HAVING count(*) > 1
  ) d;
  IF NOT FOUND THEN
    ALTER TABLE public.blood_camps
      ADD CONSTRAINT blood_camps_organizer_name_date_unique UNIQUE (organizer_id, name, date);
  ELSE
    RAISE WARNING 'blood_camps has duplicate (organizer_id, name, date) rows; idempotency constraint NOT applied. Clean duplicates manually before applying.';
  END IF;
END $$;

-- 4. Organizer_id immutability enforced via 202609150008 trigger (camp_verified_immutable_organizer)