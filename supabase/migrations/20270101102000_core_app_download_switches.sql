-- Google Play, the App Store and the APK each get their own on/off switch for the landing page.
-- A link that is switched off stays saved.

alter table public.app_release_config
  add column if not exists android_on boolean not null default false,
  add column if not exists ios_on boolean not null default false,
  add column if not exists apk_on boolean not null default false;

-- Where no link was ever saved, the website offered this APK by itself. Now it is an ordinary link.
update public.app_release_config
set apk_url = 'https://expo.dev/artifacts/eas/a1sgcCOW4fm8n-WEzdQ3TtfklIYZTc-PWEBVDagllYQ.apk',
    status = 'public'
where id = 'default' and android_url is null and ios_url is null and apk_url is null;

update public.app_release_config
set android_on = status = 'public' and android_url is not null,
    ios_on = status = 'public' and ios_url is not null,
    apk_on = status = 'public' and apk_url is not null;

-- Nothing can be switched on without a link
alter table public.app_release_config
  add constraint app_release_config_on_needs_link check (
    (not android_on or android_url is not null)
    and (not ios_on or ios_url is not null)
    and (not apk_on or apk_url is not null)
  );

-- The old version has fewer parameters; keeping both would make short calls ambiguous
drop function public.update_app_release_config(text, text, text, text, text, text, text);

-- status stays for installed apps that still read or send it: 'public' means something is on.
-- Without the switches, as an older app calls it, status decides for every saved link.
create function public.update_app_release_config(
  p_status text,
  p_version_label text,
  p_android_url text default null,
  p_ios_url text default null,
  p_apk_url text default null,
  p_release_note_en text default null,
  p_release_note_bn text default null,
  p_android_on boolean default null,
  p_ios_on boolean default null,
  p_apk_on boolean default null
)
returns public.app_release_config
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_android_url text := nullif(trim(coalesce(p_android_url, '')), '');
  v_ios_url text := nullif(trim(coalesce(p_ios_url, '')), '');
  v_apk_url text := nullif(trim(coalesce(p_apk_url, '')), '');
  v_android_on boolean := coalesce(p_android_on, p_status = 'public' and v_android_url is not null);
  v_ios_on boolean := coalesce(p_ios_on, p_status = 'public' and v_ios_url is not null);
  v_apk_on boolean := coalesce(p_apk_on, p_status = 'public' and v_apk_url is not null);
  v_old_row public.app_release_config;
  v_new_row public.app_release_config;
begin
  if v_actor_id is null or not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('in_progress', 'public') then
    raise exception 'Invalid release status: %', p_status;
  end if;

  select * into v_old_row
  from public.app_release_config
  where id = 'default';

  insert into public.app_release_config (
    id, status, version_label,
    android_url, ios_url, apk_url,
    android_on, ios_on, apk_on,
    release_note_en, release_note_bn,
    updated_by, updated_at
  )
  values (
    'default',
    case when v_android_on or v_ios_on or v_apk_on then 'public' else 'in_progress' end,
    coalesce(nullif(trim(p_version_label), ''), 'v1.0.0'),
    v_android_url, v_ios_url, v_apk_url,
    v_android_on, v_ios_on, v_apk_on,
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
    android_on = excluded.android_on,
    ios_on = excluded.ios_on,
    apk_on = excluded.apk_on,
    release_note_en = excluded.release_note_en,
    release_note_bn = excluded.release_note_bn,
    updated_by = excluded.updated_by,
    updated_at = excluded.updated_at
  returning * into v_new_row;

  -- record_id is a uuid and this table's id is text, so it stays empty
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (v_actor_id, 'UPDATE', 'app_release_config', null, to_jsonb(v_old_row), to_jsonb(v_new_row));

  return v_new_row;
end;
$$;

revoke all on function public.update_app_release_config(text, text, text, text, text, text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.update_app_release_config(text, text, text, text, text, text, text, boolean, boolean, boolean) to authenticated;
