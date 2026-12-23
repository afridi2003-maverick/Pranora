-- ============================================================
-- ADM-COMPLETE: Account status, App Settings, & strict Admin RBAC
-- Owner: Afridi
-- ============================================================

-- 1. Account moderation status on profiles (active / suspended / blocked)
alter table public.profiles
  add column if not exists account_status text not null default 'active'
  check (account_status in ('active', 'suspended', 'blocked'));

create index if not exists profiles_account_status_idx
  on public.profiles (account_status);

create index if not exists profiles_created_at_idx
  on public.profiles (created_at desc);

-- Ensure admins can read/update all profiles (RLS)
drop policy if exists "profiles: admin read all" on public.profiles;
create policy "profiles: admin read all"
  on public.profiles for select
  using (public.is_admin());

drop policy if exists "profiles: admin update all" on public.profiles;
create policy "profiles: admin update all"
  on public.profiles for update
  using (public.is_admin())
  with check (public.is_admin());

-- Prevent non-admin users from modifying their own account_status
create or replace function public.protect_profile_moderation_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('role', true) <> 'service_role'
     and not public.is_admin()
     and new.account_status is distinct from old.account_status then
    raise exception 'Only administrators can change account status';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_moderation_fields on public.profiles;
create trigger trg_protect_profile_moderation_fields
  before update on public.profiles
  for each row execute function public.protect_profile_moderation_fields();

-- 2. Ensure users cannot escalate their own role in user_roles
drop policy if exists "user_roles: admin manage all" on public.user_roles;
create policy "user_roles: admin manage all"
  on public.user_roles for all
  using (public.is_admin())
  with check (public.is_admin());

-- 3. App Settings table (maintenance mode & feature toggles)
create table if not exists public.app_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  description text,
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now()
);

alter table public.app_settings enable row level security;

drop policy if exists "app_settings: authenticated read" on public.app_settings;
create policy "app_settings: authenticated read"
  on public.app_settings for select
  to authenticated
  using (true);

drop policy if exists "app_settings: admin manage" on public.app_settings;
create policy "app_settings: admin manage"
  on public.app_settings for all
  using (public.is_admin())
  with check (public.is_admin());

-- Seed default settings safely (idempotent)
insert into public.app_settings (key, value, description)
values
  ('maintenance_mode', '{"enabled": false, "message_bn": "রক্ষণাবেক্ষণ চলছে। কিছুক্ষণ পরে চেষ্টা করুন।", "message_en": "Maintenance in progress. Please check back soon."}'::jsonb, 'Global maintenance mode toggle'),
  ('feature_flags', '{"ai_vet": true, "shop": true, "adoption": true, "rescue": true, "online_consult": true, "pet_taxi": true, "training": true, "sitting": true, "new_registrations": true}'::jsonb, 'Enable or disable app modules')
on conflict (key) do nothing;
