-- ============================================================
-- LIFELINK LOCAL BASELINE SCHEMA (202609150000)
-- Provides foundational DDL for local Supabase initialization
-- Matches remote production pre-existing tables and functions
-- All statements use IF NOT EXISTS for complete idempotency
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Users table
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text,
  name text,
  role text DEFAULT 'requester' CHECK (role IN ('donor', 'requester', 'hospital_admin', 'super_admin')),
  phone text,
  city text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_select_own" ON public.users
  FOR SELECT USING (id = auth.uid());

CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (id = auth.uid());

-- Helper: get_my_role
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

-- 2. Donor profiles table
CREATE TABLE IF NOT EXISTS public.donor_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id),
  blood_group text,
  city text,
  is_available boolean DEFAULT true,
  availability boolean DEFAULT true,
  reliability_score numeric DEFAULT 50,
  last_donation_date date,
  date_of_birth date,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.donor_profiles ENABLE ROW LEVEL SECURITY;

-- 3. Requests table
CREATE TABLE IF NOT EXISTS public.requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid REFERENCES public.users(id),
  blood_group text NOT NULL,
  units_needed int DEFAULT 1,
  urgency text DEFAULT 'normal',
  hospital_name text,
  city text,
  status text DEFAULT 'open',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;

-- 4. Matches table
CREATE TABLE IF NOT EXISTS public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES public.requests(id),
  donor_id uuid REFERENCES public.users(id),
  response_status text DEFAULT 'pending',
  responded_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

-- 5. Donations table
CREATE TABLE IF NOT EXISTS public.donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES public.requests(id),
  donor_id uuid REFERENCES public.users(id),
  completion_status text,
  units_donated int DEFAULT 1,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;

-- Stub run_matching
CREATE OR REPLACE FUNCTION public.run_matching(p_request_id uuid, p_exclude_donor_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  NULL;
END;
$$;

-- Function stubs for pre-existing SECURITY DEFINER functions (needed for 20260917 grants)
CREATE OR REPLACE FUNCTION public.create_blood_request() RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END; $$;
CREATE OR REPLACE FUNCTION public.donor_has_match_for_request() RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN RETURN false; END; $$;
CREATE OR REPLACE FUNCTION public.is_camp_organizer(p_camp_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.blood_camps
    WHERE id = p_camp_id AND organizer_id = auth.uid()
  );
END;
$$;
CREATE OR REPLACE FUNCTION public.request_belongs_to_me() RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN RETURN false; END; $$;
CREATE OR REPLACE FUNCTION public.validate_email_token(p_certificate_number text, p_email_token text)
RETURNS TABLE(valid boolean, email text, full_name text, certificate_number text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY SELECT false, NULL::text, NULL::text, NULL::text;
END;
$$;
CREATE OR REPLACE FUNCTION public.rls_auto_enable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END; $$;

-- 6. Blood camps table
CREATE TABLE IF NOT EXISTS public.blood_camps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id uuid REFERENCES public.users(id),
  name text NOT NULL,
  city text NOT NULL,
  location text NOT NULL,
  date date NOT NULL DEFAULT current_date,
  camp_date date,
  start_time time NOT NULL DEFAULT '09:00:00',
  end_time time NOT NULL DEFAULT '17:00:00',
  status text DEFAULT 'upcoming',
  verified boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.blood_camps ENABLE ROW LEVEL SECURITY;

-- 6b. Blood banks table
CREATE TABLE IF NOT EXISTS public.blood_banks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text,
  state text,
  district text,
  city text,
  address text,
  phone text,
  verified boolean DEFAULT true,
  component_enabled boolean DEFAULT true,
  latitude double precision,
  longitude double precision,
  source_id text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.blood_banks ENABLE ROW LEVEL SECURITY;

-- 7. Camp registrations table
CREATE TABLE IF NOT EXISTS public.camp_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  camp_id uuid REFERENCES public.blood_camps(id),
  donor_id uuid REFERENCES public.users(id),
  registered_at timestamptz DEFAULT now()
);

ALTER TABLE public.camp_registrations ENABLE ROW LEVEL SECURITY;

-- 8. Pledges sequence and table
CREATE SEQUENCE IF NOT EXISTS public.pledge_certificate_number_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

GRANT USAGE, SELECT ON SEQUENCE public.pledge_certificate_number_seq TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.pledges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  city text NOT NULL,
  age_confirmed boolean NOT NULL DEFAULT false,
  pledge_confirmed boolean NOT NULL DEFAULT false,
  pledged_at timestamptz NOT NULL DEFAULT now(),
  certificate_number text UNIQUE NOT NULL,
  email_status text NOT NULL DEFAULT 'pending',
  email_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  gender text,
  date_of_birth date,
  mobile_number text,
  state text,
  district text,
  pincode text
);

ALTER TABLE public.pledges ENABLE ROW LEVEL SECURITY;

-- Basic initial policies for pledges (hardened by subsequent migrations)
CREATE POLICY "public_insert_pledge" ON public.pledges
  FOR INSERT WITH CHECK (true);

CREATE POLICY "public_read_certificate" ON public.pledges
  FOR SELECT USING (true);
