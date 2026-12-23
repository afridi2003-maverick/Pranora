-- ============================================================
-- AUTH: Sign Up Support Migration
-- - Case-insensitive unique email index on profiles
-- - SECURITY DEFINER duplicate-check RPC (booleans only, no PII)
-- - auth.users trigger to auto-create profile + default owner role
-- ============================================================

-- 1. Enforce case-insensitive email uniqueness (phone UNIQUE already exists from core_initial)
create unique index if not exists profiles_email_lower_uidx
  on public.profiles (lower(email))
  where email is not null;

-- 2. Ensure phone format check covers BD operator prefixes cleanly (non-breaking)
--    profiles.phone already has UNIQUE constraint and check '^\+8801[0-9]{9}$'.
--    Enforce uniqueness index explicitly in case an older snapshot dropped it.
create unique index if not exists profiles_phone_uidx
  on public.profiles (phone)
  where phone is not null;

-- 3. Duplicate check RPC returning booleans only (never leaks user profile data).
--    Note: Rate-limit /api/auth/signup at edge/WAF in production to mitigate enumeration.
create or replace function public.check_signup_duplicates(
  p_phone text,
  p_email text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_phone text := nullif(btrim(p_phone), '');
  v_email text := nullif(lower(btrim(p_email)), '');
  v_phone_exists boolean := false;
  v_email_exists boolean := false;
begin
  if v_phone is not null then
    select exists (
      select 1 from public.profiles where phone = v_phone
    ) into v_phone_exists;
  end if;

  if v_email is not null then
    select exists (
      select 1 from public.profiles where lower(email) = v_email
    ) into v_email_exists;
  end if;

  return jsonb_build_object(
    'phone_exists', v_phone_exists,
    'email_exists', v_email_exists
  );
end;
$$;

grant execute on function public.check_signup_duplicates(text, text) to anon, authenticated;

-- 4. Auto-create public.profiles and default verified 'owner' role when auth.users row is created
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');
  v_raw_phone text := coalesce(
    nullif(btrim(new.phone), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
  );
  v_phone text := case
    when v_raw_phone ~ '^\+8801[3-9][0-9]{8}$' then v_raw_phone
    else null
  end;
  v_email text := nullif(lower(btrim(new.email)), '');
  v_locale app_locale := case
    when new.raw_user_meta_data ->> 'locale' = 'en' then 'en'::app_locale
    else 'bn'::app_locale
  end;
begin
  insert into public.profiles (id, full_name, phone, email, locale)
  values (new.id, v_full_name, v_phone, v_email, v_locale)
  on conflict (id) do update
  set
    full_name = coalesce(excluded.full_name, public.profiles.full_name),
    phone     = coalesce(excluded.phone, public.profiles.phone),
    email     = coalesce(excluded.email, public.profiles.email),
    locale    = excluded.locale,
    updated_at = now();

  insert into public.user_roles (user_id, role, status, verified_at)
  values (new.id, 'owner'::user_role, 'verified'::verification_status, now())
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
