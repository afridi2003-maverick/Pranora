-- ============================================================
-- Blocked and suspended accounts
--
-- Users could clear their own is_blocked flag, and a blocked account could still
-- book, order, report and post until its session expired.
-- ============================================================

create or replace function public.protect_profile_moderation_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.account_status <> 'active' or new.is_blocked then
      raise exception 'Only administrators can set account status';
    end if;
    new.email_verified := false;
    new.email_verified_at := null;
    return new;
  end if;

  if new.account_status is distinct from old.account_status
     or new.is_blocked is distinct from old.is_blocked then
    raise exception 'Only administrators can change account status';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_profile_moderation_fields on public.profiles;
create trigger trg_protect_profile_moderation_fields
  before insert or update on public.profiles
  for each row execute function public.protect_profile_moderation_fields();

create or replace function public.require_active_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.profiles
    where id = auth.uid()
      and (is_blocked or account_status <> 'active')
  ) then
    raise exception 'This account is suspended or blocked' using errcode = '42501';
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'bookings', 'orders', 'payments', 'reviews', 'providers', 'user_roles',
    'animal_reports', 'lost_found_sightings', 'rescue_case_updates',
    'adoption_listings', 'adoption_applications', 'content_reports',
    'sitting_bookings', 'training_bookings', 'pet_taxi_rides',
    'online_consultations', 'provider_payouts', 'clinic_suggestions'
  ]
  loop
    execute format('drop trigger if exists trg_require_active_account on public.%I', t);
    execute format(
      'create trigger trg_require_active_account before insert on public.%I
         for each row execute function public.require_active_account()', t);
  end loop;
end;
$$;
