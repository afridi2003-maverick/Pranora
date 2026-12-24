-- People could put anyone's phone number on their profile, and clinics, shelters and rescuers
-- call that number. A number confirmed by code stays tied to the profile until a new one is.
create or replace function public.keep_confirmed_phone()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_confirmed text;
begin
  if new.phone is not distinct from old.phone
     or coalesce(auth.role(), '') not in ('anon', 'authenticated')
     or public.is_admin() then
    return new;
  end if;

  select phone into v_confirmed from auth.users
  where id = new.id and phone_confirmed_at is not null;

  -- Auth stores numbers without the plus sign
  if v_confirmed is not null and ltrim(coalesce(new.phone, ''), '+') <> ltrim(v_confirmed, '+') then
    raise exception 'Your phone number was confirmed by code and cannot be changed here';
  end if;
  return new;
end;
$$;

revoke execute on function public.keep_confirmed_phone() from public, anon, authenticated;

drop trigger if exists trg_keep_confirmed_phone on public.profiles;
create trigger trg_keep_confirmed_phone
  before update of phone on public.profiles
  for each row execute function public.keep_confirmed_phone();
