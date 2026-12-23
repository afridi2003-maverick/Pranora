-- ============================================================
-- Super admin overview, and an audit trail for what admins do by hand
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
  if auth.uid() is null or not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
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

revoke all on function public.get_superadmin_overview() from public, anon;
grant execute on function public.get_superadmin_overview() to authenticated;

-- ------------------------------------------------------------
-- Changes an admin makes with their own session. Only the changed columns are kept,
-- so the log does not collect personal data it does not need.
-- ------------------------------------------------------------
create or replace function public.audit_admin_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) else '{}'::jsonb end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) else '{}'::jsonb end;
  v_row jsonb := case when tg_op = 'DELETE' then v_old else v_new end;
  v_old_diff jsonb;
  v_new_diff jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    return null;
  end if;

  select jsonb_object_agg(key, value) into v_old_diff
  from jsonb_each(v_old) where v_new -> key is distinct from value and key <> 'updated_at';
  select jsonb_object_agg(key, value) into v_new_diff
  from jsonb_each(v_new) where v_old -> key is distinct from value and key <> 'updated_at';

  if v_old_diff is null and v_new_diff is null then
    return null;
  end if;

  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    case when tg_table_name <> 'app_settings' then (v_row ->> 'id')::uuid end,
    v_old_diff,
    case when tg_table_name = 'app_settings'
      then coalesce(v_new_diff, '{}'::jsonb) || jsonb_build_object('key', v_row -> 'key')
      else v_new_diff
    end
  );
  return null;
end;
$$;

revoke all on function public.audit_admin_change() from public, anon, authenticated;

drop trigger if exists trg_audit_admin_app_settings on public.app_settings;
create trigger trg_audit_admin_app_settings
  after insert or update or delete on public.app_settings
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_payouts on public.provider_payouts;
create trigger trg_audit_admin_payouts
  after update on public.provider_payouts
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_refunds on public.payments;
create trigger trg_audit_admin_refunds
  after update of refund_status, refund_admin_note on public.payments
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_reports on public.content_reports;
create trigger trg_audit_admin_reports
  after update on public.content_reports
  for each row execute function public.audit_admin_change();

drop trigger if exists trg_audit_admin_account_status on public.profiles;
create trigger trg_audit_admin_account_status
  after update of account_status, is_blocked on public.profiles
  for each row execute function public.audit_admin_change();

-- The log is append-only, also for the service key
revoke update, delete, truncate on public.audit_logs from anon, authenticated, service_role;
