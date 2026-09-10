-- Create RPC function to safely create a pledge with server-side certificate generation
-- This prevents clients from choosing certificate numbers and ensures atomicity

create or replace function public.create_pledge(
  p_full_name text,
  p_email text,
  p_city text,
  p_age_confirmed boolean,
  p_pledge_confirmed boolean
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
begin
  -- Input validation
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
    pledged_at
  ) values (
    trim(p_full_name),
    lower(trim(p_email)),
    trim(p_city),
    true,
    true,
    v_cert_number,
    v_pledged_at
  );

  -- Return success with certificate details
  return query select true, v_cert_number::text, v_pledged_at, null::text;

exception when others then
  return query select false, null::text, null::timestamptz, ('Error creating pledge: ' || sqlstate || ' ' || sqlerrm)::text;
end;
$$;

-- Grant execute permission to anon role (public can call this)
grant execute on function public.create_pledge(text, text, text, boolean, boolean) to anon;
