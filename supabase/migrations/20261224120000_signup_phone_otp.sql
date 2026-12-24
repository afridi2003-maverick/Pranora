-- ============================================================
-- AUTH: Phone OTP sign up
-- on_auth_user_created adds the profile before the OTP is entered, so an abandoned
-- sign up used to block its phone and email for good. Count confirmed accounts only.
-- Requires "Confirm phone" and an SMS provider in Supabase Auth settings.
-- ============================================================
create or replace function public.check_signup_duplicates(
  p_phone text,
  p_email text
)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with confirmed as (
    select p.phone, lower(p.email) as email
    from public.profiles p
    join auth.users u on u.id = p.id
    where u.phone_confirmed_at is not null or u.email_confirmed_at is not null
  )
  select jsonb_build_object(
    'phone_exists', exists (select 1 from confirmed where phone = nullif(btrim(p_phone), '')),
    'email_exists', exists (select 1 from confirmed where email = nullif(lower(btrim(p_email)), ''))
  );
$$;
