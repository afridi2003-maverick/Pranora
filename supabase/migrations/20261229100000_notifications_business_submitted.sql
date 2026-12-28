-- ============================================================
-- Admins hear about a business that waits for review
--
-- A new shop, clinic, shelter or other business was saved as pending and nobody was told.
-- Every active admin now gets one notice, also when a refused business is sent in again.
-- A notice that fails is reported as a warning and never stops the application itself.
-- ============================================================

create or replace function public.notify_provider_submitted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid;
  v_name_bn text := coalesce(nullif(btrim(new.name_bn), ''), new.name_en);
  v_name_en text := coalesce(nullif(btrim(new.name_en), ''), new.name_bn);
begin
  if tg_op = 'UPDATE' and old.verification is not distinct from new.verification then
    return null;
  end if;

  for v_admin in
    select distinct ur.user_id
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.role in ('admin', 'superadmin')
      and ur.status = 'verified'
      and p.account_status = 'active'
  loop
    perform public.notify(v_admin, 'provider_submitted', jsonb_build_object(
      'type', 'provider_submitted',
      'provider_id', new.id,
      'title_bn', 'নতুন প্রতিষ্ঠানের আবেদন',
      'title_en', 'New business to review',
      'body_bn', coalesce(v_name_bn || ': ', '') || 'যাচাই পাতার "প্রতিষ্ঠান" অংশে দেখুন।',
      'body_en', coalesce(v_name_en || ': ', '') || 'see Businesses on the Verifications page.'
    ));
  end loop;
  return null;
exception when others then
  raise warning 'notify_provider_submitted failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.notify_provider_submitted() from public, anon, authenticated;

drop trigger if exists trg_notify_provider_submitted on public.providers;
create trigger trg_notify_provider_submitted
  after insert or update of verification on public.providers
  for each row
  when (new.verification = 'pending')
  execute function public.notify_provider_submitted();
