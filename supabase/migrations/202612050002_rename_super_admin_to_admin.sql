-- Migrate role key 'super_admin' -> 'admin' cleanly across users, constraints, RLS policies, and RAG chunks.

-- 1. Temporarily allow both 'admin' and 'super_admin' during data transition
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role = ANY (ARRAY['donor'::text, 'requester'::text, 'organizer'::text, 'admin'::text, 'super_admin'::text]));

-- 2. Convert any existing 'super_admin' users to 'admin'
UPDATE public.users
SET role = 'admin'
WHERE role = 'super_admin';

-- 3. Lock CHECK constraint to the canonical 4 roles: donor, requester, organizer, admin
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role = ANY (ARRAY['donor'::text, 'requester'::text, 'organizer'::text, 'admin'::text]));

COMMENT ON COLUMN public.users.role IS 'Valid roles: donor, requester, organizer, admin.';

-- 4. Update RLS policies across public tables to use role = 'admin'
DROP POLICY IF EXISTS "Super admin can manage blood banks" ON public.blood_banks;
DROP POLICY IF EXISTS "Admin can manage blood banks" ON public.blood_banks;
CREATE POLICY "Admin can manage blood banks"
  ON public.blood_banks
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'admin'::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'admin'::text
    )
  );

DROP POLICY IF EXISTS "Super admins manage all camps" ON public.blood_camps;
DROP POLICY IF EXISTS "Admins manage all camps" ON public.blood_camps;
CREATE POLICY "Admins manage all camps"
  ON public.blood_camps
  FOR ALL
  TO public
  USING (public.get_my_role() = 'admin'::text);

DROP POLICY IF EXISTS "Super admins update all registrations" ON public.camp_registrations;
DROP POLICY IF EXISTS "Admins update all registrations" ON public.camp_registrations;
CREATE POLICY "Admins update all registrations"
  ON public.camp_registrations
  FOR UPDATE
  TO public
  USING (public.get_my_role() = 'admin'::text);

DROP POLICY IF EXISTS "Super admins view all registrations" ON public.camp_registrations;
DROP POLICY IF EXISTS "Admins view all registrations" ON public.camp_registrations;
CREATE POLICY "Admins view all registrations"
  ON public.camp_registrations
  FOR SELECT
  TO public
  USING (public.get_my_role() = 'admin'::text);

DROP POLICY IF EXISTS "Super admins can view all requests" ON public.requests;
DROP POLICY IF EXISTS "Admins can view all requests" ON public.requests;
CREATE POLICY "Admins can view all requests"
  ON public.requests
  FOR SELECT
  TO authenticated
  USING (public.get_my_role() = 'admin'::text);

DROP POLICY IF EXISTS "users_super_admin_all_select" ON public.users;
DROP POLICY IF EXISTS "users_admin_all_select" ON public.users;
CREATE POLICY "users_admin_all_select"
  ON public.users
  FOR SELECT
  TO public
  USING (public.get_my_role() = 'admin'::text);

-- 5. Clean up Karishma knowledge chunks referencing legacy Super Admin labels/routes
UPDATE public.ai_knowledge_chunks
SET chunk_text = regexp_replace(
  regexp_replace(
    regexp_replace(
      replace(
        replace(chunk_text, '/dashboard/super-admin', '/dashboard/admin'),
        'super_admin',
        'admin'
      ),
      'Super[- ]Administrators?',
      'Admins',
      'gi'
    ),
    'Super[- ]Admins?',
    'Admins',
    'gi'
  ),
  'Super Admins',
  'Admins',
  'gi'
)
WHERE chunk_text ~* 'super[-_ ]?admin|super[- ]?administrator';
