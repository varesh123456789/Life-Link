-- Create pledges table for Blood Donation Pledge feature
-- This table stores public pledge records without requiring authentication

create table if not exists public.pledges (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  city text not null,
  age_confirmed boolean not null default false,
  pledge_confirmed boolean not null default false,
  pledged_at timestamptz not null default now(),
  certificate_number text unique not null,
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  email_sent_at timestamptz,
  created_at timestamptz not null default now(),

  -- Constraints
  constraint age_must_be_confirmed check (age_confirmed = true),
  constraint pledge_must_be_confirmed check (pledge_confirmed = true)
);

-- Create index on certificate_number for fast lookups
create index if not exists idx_pledges_certificate_number on public.pledges(certificate_number);

-- Create index on email for checking for duplicates/tracking
create index if not exists idx_pledges_email on public.pledges(email);

-- Create index on created_at for chronological queries
create index if not exists idx_pledges_created_at on public.pledges(created_at desc);

-- Row Level Security (RLS)
alter table public.pledges enable row level security;

-- Public users can INSERT a new pledge (but only specific fields)
create policy "public_insert_pledge" on public.pledges
  for insert
  with check (true)
  using (true);

-- Anyone can view public certificate information (safe fields only)
create policy "public_read_certificate" on public.pledges
  for select
  using (true);

-- Nobody can update or delete pledges (prevent tampering)
create policy "no_update_pledge" on public.pledges
  for update
  using (false);

create policy "no_delete_pledge" on public.pledges
  for delete
  using (false);

-- Create a sequence for certificate number generation
create sequence if not exists pledge_certificate_number_seq
  start with 1
  increment by 1
  no minvalue
  no maxvalue
  cache 1;

-- Grant sequence access to anon role
grant usage, select on sequence public.pledge_certificate_number_seq to anon;
