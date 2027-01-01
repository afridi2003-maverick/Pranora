-- Only someone who chose to be a pet owner gets that role. Anyone can still add it later themselves.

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

  -- The app's older versions send no account type, so those accounts are pet owners as before.
  -- The person can write this value themselves, so it must never give any other role.
  if coalesce(new.raw_user_meta_data ->> 'account_type', 'consumer') = 'consumer' then
    insert into public.user_roles (user_id, role, status, verified_at)
    values (new.id, 'owner'::user_role, 'verified'::verification_status, now())
    on conflict (user_id, role) do nothing;
  end if;

  return new;
end;
$$;
