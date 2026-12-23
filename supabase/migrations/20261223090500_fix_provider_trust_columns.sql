-- ============================================================================
-- Security fix: provider self-verification / trust-column tampering (FIND-06)
-- ----------------------------------------------------------------------------
-- The providers INSERT/UPDATE policies let the owner write any column, so a
-- normal user could self-register (or update) a provider with
-- verification='verified', is_government=true and a spoofed rating — appearing
-- as a trusted/government clinic to pet owners.
--
-- Fix: a BEFORE INSERT/UPDATE trigger forces the trust columns to safe values
-- for direct client writes. Admins (is_admin()) and SECURITY DEFINER paths
-- (current_user = postgres/supabase_admin, e.g. register_provider and the admin
-- verification flow) may still set them. Inside a trigger, current_user
-- correctly reflects the caller context (authenticated for a direct write,
-- postgres when invoked from a definer function). Forward-only.
-- ============================================================================

create or replace function public.guard_provider_trust_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Trusted writers: admins and SECURITY DEFINER / superuser contexts.
  if public.is_admin() or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.verification := 'pending';
    new.is_government := false;
    new.rating_avg := 0;
    new.rating_count := 0;
  else
    -- Preserve the trust columns on a direct owner update.
    new.verification := old.verification;
    new.is_government := old.is_government;
    new.rating_avg := old.rating_avg;
    new.rating_count := old.rating_count;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_provider_trust_columns on public.providers;
create trigger trg_guard_provider_trust_columns
  before insert or update on public.providers
  for each row execute function public.guard_provider_trust_columns();
