-- Admin-controlled mobile app release configuration (AppDownloadBanner)
-- Supports 'in_progress' (Coming Soon / In Development) and 'public' (Store/APK downloads active).

create table if not exists public.app_release_config (
  id text primary key default 'default' check (id = 'default'),
  status text not null default 'in_progress' check (status in ('in_progress', 'public')),
  version_label text not null default 'v1.0.0-beta',
  android_url text,
  ios_url text,
  apk_url text,
  release_note_en text not null default 'Pranora mobile app for iOS and Android is currently in active beta testing.',
  release_note_bn text not null default 'প্রাণোরার অ্যান্ড্রয়েড ও আইওএস মোবাইল অ্যাপ বর্তমানে বিটা পরীক্ষায় রয়েছে।',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Seed singleton default row
insert into public.app_release_config (id, status, version_label)
values ('default', 'in_progress', 'v1.0.0-beta')
on conflict (id) do nothing;

alter table public.app_release_config enable row level security;

-- Public read so the AppDownloadBanner above Footer works for all visitors
create policy "app_release_config: public read"
  on public.app_release_config
  for select
  using (true);

-- Only verified admins may insert/update/delete
create policy "app_release_config: admin insert"
  on public.app_release_config
  for insert
  with check (public.is_admin());

create policy "app_release_config: admin update"
  on public.app_release_config
  for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "app_release_config: admin delete"
  on public.app_release_config
  for delete
  using (public.is_admin());

-- Admin RPC to update app release configuration with audit logging
create or replace function public.update_app_release_config(
  p_status text,
  p_version_label text,
  p_android_url text default null,
  p_ios_url text default null,
  p_apk_url text default null,
  p_release_note_en text default null,
  p_release_note_bn text default null
)
returns public.app_release_config
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_old_row public.app_release_config;
  v_new_row public.app_release_config;
begin
  if v_actor_id is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_status not in ('in_progress', 'public') then
    raise exception 'Invalid release status: %', p_status;
  end if;

  select * into v_old_row
  from public.app_release_config
  where id = 'default';

  insert into public.app_release_config (
    id,
    status,
    version_label,
    android_url,
    ios_url,
    apk_url,
    release_note_en,
    release_note_bn,
    updated_by,
    updated_at
  )
  values (
    'default',
    p_status,
    coalesce(nullif(trim(p_version_label), ''), 'v1.0.0'),
    nullif(trim(coalesce(p_android_url, '')), ''),
    nullif(trim(coalesce(p_ios_url, '')), ''),
    nullif(trim(coalesce(p_apk_url, '')), ''),
    coalesce(nullif(trim(coalesce(p_release_note_en, '')), ''), 'Pranora mobile app update.'),
    coalesce(nullif(trim(coalesce(p_release_note_bn, '')), ''), 'প্রাণোরা মোবাইল অ্যাপ আপডেট।'),
    v_actor_id,
    now()
  )
  on conflict (id)
  do update set
    status = excluded.status,
    version_label = excluded.version_label,
    android_url = excluded.android_url,
    ios_url = excluded.ios_url,
    apk_url = excluded.apk_url,
    release_note_en = excluded.release_note_en,
    release_note_bn = excluded.release_note_bn,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at
  returning * into v_new_row;

  -- Record audit log if audit_logs table exists
  if to_regclass('public.audit_logs') is not null then
    insert into public.audit_logs (
      actor_id,
      action,
      table_name,
      record_id,
      old_data,
      new_data
    )
    values (
      v_actor_id,
      'UPDATE',
      'app_release_config',
      'default',
      to_jsonb(v_old_row),
      to_jsonb(v_new_row)
    );
  end if;

  return v_new_row;
end;
$$;
