-- ============================================================================
-- Security fix: price / payment tampering (AUDIT FIND-18)
-- ----------------------------------------------------------------------------
-- (a) create_online_consultation trusted the client-supplied p_fee_bdt, so a
--     caller could book a consult for 1 BDT. Derive the fee from the vet's
--     configured consultation_fee instead.
-- (b) A booking owner could PATCH their own bookings row to price=1,
--     payment_status='paid'. Add a SECURITY INVOKER guard trigger that keeps
--     price / payment_status / payment_method server-controlled for direct
--     client writes (definer RPCs run as postgres and admins are exempt).
-- Forward-only.
-- ============================================================================

create or replace function public.create_online_consultation(
  p_vet_id uuid,
  p_pet_id uuid,
  p_call_mode text,
  p_chief_complaint text,
  p_fee_bdt integer,          -- kept for signature compatibility; ignored (see below)
  p_scheduled_at timestamptz
)
returns online_consultations
language plpgsql
security definer
set search_path = public      -- FIND-34: pin search_path
as $function$
declare
  v_user_id uuid := auth.uid();
  v_fee integer;
  v_row public.online_consultations;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- FIND-18: the fee is set by the vet, never by the caller.
  select consultation_fee into v_fee from public.vets where id = p_vet_id;
  if v_fee is null then
    raise exception 'Consultation fee is not configured for this vet';
  end if;

  insert into public.online_consultations (
    owner_user_id, vet_id, pet_id, call_mode, chief_complaint,
    fee_bdt, scheduled_at, transaction_id, status
  )
  values (
    v_user_id, p_vet_id, p_pet_id, p_call_mode, p_chief_complaint,
    v_fee, p_scheduled_at,
    'ONL-' || replace(gen_random_uuid()::text, '-', ''),
    'pending_payment'
  )
  returning * into v_row;

  return v_row;
end;
$function$;

-- (b) Guard booking payment columns against direct client tampering.
create or replace function public.guard_booking_payment_columns()
returns trigger
language plpgsql
security invoker                -- must see the real caller role, not postgres
set search_path = public
as $$
begin
  -- Definer RPCs (create_booking, record_cash_payment, the payment verify RPC)
  -- run as postgres/supabase_admin; admins may also adjust. Everyone else is a
  -- direct client write and must not set these columns.
  if current_user in ('postgres', 'supabase_admin') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    new.price          := old.price;
    new.payment_status := old.payment_status;
    new.payment_method := old.payment_method;
  elsif tg_op = 'INSERT' then
    new.price          := null;
    new.payment_status := 'pending'::payment_status;
    new.payment_method := coalesce(new.payment_method, 'cash'::payment_method);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_booking_payment_columns on public.bookings;
create trigger trg_guard_booking_payment_columns
  before insert or update on public.bookings
  for each row execute function public.guard_booking_payment_columns();

revoke execute on function public.guard_booking_payment_columns() from public, anon, authenticated;
