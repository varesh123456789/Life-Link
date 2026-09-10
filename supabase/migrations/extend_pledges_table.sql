-- Extend pledges table with additional fields for enhanced pledge form
-- Adds: gender, date_of_birth, mobile_number, state, district, pincode

-- Add new columns to pledges table
alter table public.pledges add column if not exists gender text check (gender in ('male', 'female', 'other'));
alter table public.pledges add column if not exists date_of_birth date;
alter table public.pledges add column if not exists mobile_number text;
alter table public.pledges add column if not exists state text;
alter table public.pledges add column if not exists district text;
alter table public.pledges add column if not exists pincode text;

-- Create indexes on new fields for performance
create index if not exists idx_pledges_state on public.pledges(state);
create index if not exists idx_pledges_mobile on public.pledges(mobile_number);

-- Drop the existing function to recreate it with new parameters
drop function if exists public.create_pledge(text, text, text, boolean, boolean);

-- Recreate RPC function with extended parameters
create or replace function public.create_pledge(
  p_full_name text,
  p_email text,
  p_city text,
  p_age_confirmed boolean,
  p_pledge_confirmed boolean,
  p_gender text default null,
  p_date_of_birth date default null,
  p_mobile_number text default null,
  p_state text default null,
  p_district text default null,
  p_pincode text default null
)
returns table(
  success boolean,
  certificate_number text,
  pledged_at timestamptz,
  error text
)
language plpgsql
security definer
as $$
declare
  v_cert_number text;
  v_seq_num bigint;
  v_pledged_at timestamptz;
  v_age_years int;
begin
  -- Input validation for required fields
  if p_full_name is null or trim(p_full_name) = '' then
    return query select false, null::text, null::timestamptz, 'Full name is required'::text;
    return;
  end if;

  if p_email is null or trim(p_email) = '' then
    return query select false, null::text, null::timestamptz, 'Email is required'::text;
    return;
  end if;

  if p_city is null or trim(p_city) = '' then
    return query select false, null::text, null::timestamptz, 'City is required'::text;
    return;
  end if;

  if p_age_confirmed is not true then
    return query select false, null::text, null::timestamptz, 'Age confirmation is required'::text;
    return;
  end if;

  if p_pledge_confirmed is not true then
    return query select false, null::text, null::timestamptz, 'Pledge confirmation is required'::text;
    return;
  end if;

  -- Validate email format (basic check)
  if p_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' then
    return query select false, null::text, null::timestamptz, 'Invalid email format'::text;
    return;
  end if;

  -- Enforce reasonable field lengths
  if length(p_full_name) > 255 then
    return query select false, null::text, null::timestamptz, 'Full name is too long'::text;
    return;
  end if;

  if length(p_email) > 255 then
    return query select false, null::text, null::timestamptz, 'Email is too long'::text;
    return;
  end if;

  if length(p_city) > 255 then
    return query select false, null::text, null::timestamptz, 'City is too long'::text;
    return;
  end if;

  -- Validate optional fields if provided
  if p_gender is not null and p_gender not in ('male', 'female', 'other') then
    return query select false, null::text, null::timestamptz, 'Invalid gender value'::text;
    return;
  end if;

  if p_date_of_birth is not null then
    v_age_years := extract(year from age(now(), p_date_of_birth));
    if v_age_years < 18 then
      return query select false, null::text, null::timestamptz, 'Must be at least 18 years old'::text;
      return;
    end if;
  end if;

  if p_mobile_number is not null and length(p_mobile_number) > 20 then
    return query select false, null::text, null::timestamptz, 'Mobile number is too long'::text;
    return;
  end if;

  if p_state is not null and length(p_state) > 100 then
    return query select false, null::text, null::timestamptz, 'State name is too long'::text;
    return;
  end if;

  if p_district is not null and length(p_district) > 100 then
    return query select false, null::text, null::timestamptz, 'District name is too long'::text;
    return;
  end if;

  if p_pincode is not null and length(p_pincode) > 20 then
    return query select false, null::text, null::timestamptz, 'Pincode is too long'::text;
    return;
  end if;

  -- Generate certificate number using sequence (ensures uniqueness)
  v_seq_num := nextval('public.pledge_certificate_number_seq');
  v_cert_number := 'LL-PLEDGE-' || lpad(v_seq_num::text, 6, '0');

  -- Set pledged timestamp
  v_pledged_at := now();

  -- Insert pledge record with normalized/trimmed data
  insert into public.pledges (
    full_name,
    email,
    city,
    age_confirmed,
    pledge_confirmed,
    certificate_number,
    pledged_at,
    gender,
    date_of_birth,
    mobile_number,
    state,
    district,
    pincode
  ) values (
    trim(p_full_name),
    lower(trim(p_email)),
    trim(p_city),
    true,
    true,
    v_cert_number,
    v_pledged_at,
    p_gender,
    p_date_of_birth,
    p_mobile_number,
    p_state,
    p_district,
    p_pincode
  );

  -- Return success with certificate details
  return query select true, v_cert_number::text, v_pledged_at, null::text;

exception when others then
  return query select false, null::text, null::timestamptz, ('Error creating pledge: ' || sqlstate || ' ' || sqlerrm)::text;
end;
$$;

-- Grant execute permission to anon role (public can call this)
grant execute on function public.create_pledge(text, text, text, boolean, boolean, text, date, text, text, text, text) to anon;
