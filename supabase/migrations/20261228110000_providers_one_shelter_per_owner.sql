-- An account could register a second shelter, and with two the shelter dashboard could not load.
-- Now a new one is refused while the account has one, unless its papers were rejected.
-- A trigger and not a unique index: an index could not be created while an account has two already,
-- and the trigger also covers rows that are added without register_shelter.

create or replace function public.guard_one_shelter_per_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.type is distinct from 'shelter' or new.verification = 'rejected' then
    return new;
  end if;

  -- Accounts that have two already can still be edited and reviewed
  if tg_op = 'UPDATE'
     and old.type = 'shelter'
     and old.owner_user_id = new.owner_user_id
     and old.verification <> 'rejected' then
    return new;
  end if;

  -- Two requests at the same moment wait for each other
  perform pg_advisory_xact_lock(hashtextextended('one_shelter:' || new.owner_user_id::text, 0));

  if exists (
    select 1 from public.providers p
    where p.owner_user_id = new.owner_user_id
      and p.type = 'shelter'
      and p.verification <> 'rejected'
      and p.id <> new.id
  ) then
    raise exception 'shelter_already_registered' using errcode = 'unique_violation';
  end if;

  return new;
end;
$$;

revoke all on function public.guard_one_shelter_per_owner() from public, anon, authenticated;

-- The name sorts after trg_guard_provider_trust_fields, so the final status is checked
drop trigger if exists trg_one_shelter_per_owner on public.providers;
create trigger trg_one_shelter_per_owner
  before insert or update of type, owner_user_id, verification on public.providers
  for each row execute function public.guard_one_shelter_per_owner();
