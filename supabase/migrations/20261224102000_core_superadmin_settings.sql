-- ============================================================
-- Platform settings, feature flags and the app release belong to super admins
-- ============================================================

drop policy if exists "app_settings: admin manage" on public.app_settings;
drop policy if exists "app_settings: superadmin insert" on public.app_settings;
drop policy if exists "app_settings: superadmin update" on public.app_settings;
create policy "app_settings: superadmin insert"
  on public.app_settings for insert to authenticated
  with check ((select public.is_superadmin()));
create policy "app_settings: superadmin update"
  on public.app_settings for update to authenticated
  using ((select public.is_superadmin()))
  with check ((select public.is_superadmin()));

drop policy if exists "app_config: admin write" on public.app_config;
drop policy if exists "app_config: admin update" on public.app_config;
drop policy if exists "app_config: admin delete" on public.app_config;
create policy "app_config: superadmin insert"
  on public.app_config for insert to authenticated
  with check ((select public.is_superadmin()));
create policy "app_config: superadmin update"
  on public.app_config for update to authenticated
  using ((select public.is_superadmin()))
  with check ((select public.is_superadmin()));
create policy "app_config: superadmin delete"
  on public.app_config for delete to authenticated
  using ((select public.is_superadmin()));

-- Written only through update_app_release_config(), which records the change
drop policy if exists "app_release_config: admin insert" on public.app_release_config;
drop policy if exists "app_release_config: admin update" on public.app_release_config;
drop policy if exists "app_release_config: admin delete" on public.app_release_config;

-- Saving always failed before: the audit entry put the text 'default' in a uuid column.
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
  if v_actor_id is null or not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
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

  -- record_id is a uuid and this table's id is text, so it stays empty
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
    null,
    to_jsonb(v_old_row),
    to_jsonb(v_new_row)
  );

  return v_new_row;
end;
$$;

revoke all on function public.update_app_release_config(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.update_app_release_config(text, text, text, text, text, text, text) to authenticated;
