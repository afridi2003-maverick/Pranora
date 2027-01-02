-- ============================================================
-- Admins see the platform overview and manage the app downloads, as super admins do
--
-- Only the check at the top of each function changed; the rights to call them stay as they are.
-- Platform settings and making admins stay with super admins.
-- ============================================================

create or replace function public.get_superadmin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_month timestamptz := date_trunc('month', now() at time zone 'Asia/Dhaka') at time zone 'Asia/Dhaka';
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'only_admin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'users_restricted', (
      select count(*) from public.profiles where account_status <> 'active' or is_blocked
    ),
    'users_by_role', (
      select coalesce(jsonb_object_agg(role, total), '{}'::jsonb)
      from (
        select role, count(*) as total from public.user_roles where status = 'verified' group by role
      ) r
    ),
    'bookings', (select count(*) from public.bookings),
    'bookings_month', (select count(*) from public.bookings where created_at >= v_month),
    'orders', (select count(*) from public.orders),
    'orders_month', (select count(*) from public.orders where created_at >= v_month),
    -- Only money the payment gateway confirmed; refunds are shown apart
    'revenue', (
      select coalesce(sum(amount), 0) from public.payments where status in ('paid', 'refunded')
    ),
    'revenue_month', (
      select coalesce(sum(amount), 0) from public.payments
      where status in ('paid', 'refunded') and created_at >= v_month
    ),
    'refunded', (
      select coalesce(sum(refund_amount), 0) from public.payments where refund_status = 'processed'
    )
  );
end;
$$;

create or replace function public.update_app_release_config(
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
  if v_actor_id is null or not public.is_admin() then
    raise exception 'only_admin' using errcode = '42501';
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
