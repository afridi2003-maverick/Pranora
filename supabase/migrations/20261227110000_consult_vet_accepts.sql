-- ============================================================
-- The vet accepts an online consultation, and the owner pays the vet directly
--
-- Only an online payment could confirm a consultation, and online payment is not switched on,
-- so no call could ever open. payment_status stays 'pending': the fee is still owed to the vet.
-- ============================================================

create or replace function public.accept_consultation(p_consultation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_consult public.online_consultations;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- The lock also makes a payment that starts at this moment wait for the answer
  select c.* into v_consult
  from public.online_consultations c
  join public.vets v on v.id = c.vet_id
  where c.id = p_consultation_id and v.user_id = v_uid and v.verification = 'verified'
  for update of c;
  -- The same answer for a missing consultation and for someone else's
  if not found then
    raise exception 'consult_not_found' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.profiles
    where id = v_uid and (is_blocked or account_status <> 'active')
  ) then
    raise exception 'account_blocked' using errcode = '42501';
  end if;
  if v_consult.status <> 'pending_payment' then
    raise exception 'consult_not_waiting';
  end if;
  -- As long as the owner could still start paying for it; keep in step with canAcceptConsult
  if v_consult.scheduled_at < now() - interval '30 minutes' then
    raise exception 'consult_time_passed';
  end if;
  -- A payment that arrives after this would be sent back by sync_consult_payment
  if v_consult.payment_status <> 'pending' or exists (
    select 1 from public.payments
    where consultation_id = v_consult.id and status in ('pending', 'paid')
  ) then
    raise exception 'consult_payment_started';
  end if;

  update public.online_consultations
  set status = 'confirmed', updated_at = now()
  where id = v_consult.id;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  values (
    v_consult.owner_user_id,
    'চিকিৎসক আপনার অনলাইন পরামর্শ গ্রহণ করেছেন', 'Your vet accepted the online consultation',
    'ফি সরাসরি চিকিৎসককে দিন। নির্ধারিত সময়ের ১০ মিনিট আগে কল খুলবে।',
    'Pay the fee directly to the vet. The call opens 10 minutes before its time.',
    jsonb_build_object('type', 'consult_accepted', 'consultationId', v_consult.id), 'in_app'
  );
end;
$$;

revoke all on function public.accept_consultation(uuid) from public, anon;
grant execute on function public.accept_consultation(uuid) to authenticated, service_role;

-- Until now a vet heard of a consultation only after it was paid for
create or replace function public.notify_consult_requested()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  select v.user_id,
    'অনলাইন পরামর্শের নতুন অনুরোধ', 'New online consultation request',
    'ড্যাশবোর্ডে সময় দেখে অনুরোধটি গ্রহণ করুন।',
    'See the time on your dashboard and accept the request.',
    jsonb_build_object('type', 'consult_requested', 'consultationId', new.id), 'in_app'
  from public.vets v
  where v.id = new.vet_id and v.user_id is not null;
  return null;
end;
$$;

revoke all on function public.notify_consult_requested() from public, anon, authenticated;

create trigger trg_notify_consult_requested
  after insert on public.online_consultations
  for each row when (new.status = 'pending_payment')
  execute function public.notify_consult_requested();
