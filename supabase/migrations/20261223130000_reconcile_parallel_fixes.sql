-- ============================================================
-- Reconcile two sets of audit fixes that were written in parallel
--
-- 20261223090000-092600 and 20261223100000-129000 fix many of the same problems.
-- The later files replace most of the shared functions. This file settles the
-- places where the two sets overlap or work against each other. Forward-only.
-- ============================================================

-- 1. Lost and found board
-- With security_invoker the board follows animal_reports row security, which hides
-- other people's reports, so the public board was empty for ordinary users. Run it
-- as its owner again. It only shows open lost/found posts with a rounded location,
-- and it stays read-only, so nothing can be changed or deleted through it.
alter view public.lost_found_board set (security_invoker = false, security_barrier = true);
revoke all on public.lost_found_board from public, anon, authenticated;
grant select on public.lost_found_board to anon, authenticated;

-- 2. Guards that exist twice
-- Customers have no direct write access to bookings or orders any more, and
-- guard_provider_trust_fields rejects provider tampering with a clear error.
-- These older guards silently undid changes made by the service role.
drop trigger if exists trg_guard_booking_payment_columns on public.bookings;
drop function if exists public.guard_booking_payment_columns();
drop trigger if exists trg_guard_orders_direct_insert on public.orders;
drop function if exists public.guard_orders_direct_insert();
drop trigger if exists trg_guard_provider_trust_columns on public.providers;
drop function if exists public.guard_provider_trust_columns();

-- 3. Pets: can_view_pet already covers the clinic and vet, and stops at cancelled bookings
drop policy if exists "pets: provider or vet via booking" on public.pets;

-- 4. Helpers nothing uses any more
drop function if exists public.is_superuser_session();

-- 5. Calls: a room name nobody can guess, shared by both sides of the same call
create or replace function public.initiate_call(p_booking_id uuid, p_call_type text)
returns call_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_room_name text;
  v_booking public.bookings;
  v_vet_user_id uuid;
  v_session public.call_sessions;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_call_type not in ('audio', 'video') then
    raise exception 'Invalid call type: %', p_call_type;
  end if;

  select * into v_booking from public.bookings where id = p_booking_id;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if v_booking.owner_id is distinct from v_user_id
     and not public.can_manage_booking(v_booking.location_id, v_booking.vet_id) then
    raise exception 'Not authorized to start a call for this booking';
  end if;
  select user_id into v_vet_user_id from public.vets where id = v_booking.vet_id;

  -- The second person to join must land in the same room
  select room_name into v_room_name
  from public.call_sessions
  where booking_id = p_booking_id
    and call_type = p_call_type
    and status in ('pending', 'active')
    and created_at > now() - interval '2 hours'
  order by created_at desc
  limit 1;

  if v_room_name is null then
    v_room_name := 'pranora-' || p_call_type || '-' || replace(gen_random_uuid()::text, '-', '');
  end if;

  insert into public.call_sessions (
    booking_id, call_type, status, room_name, initiated_by_user_id,
    owner_user_id, vet_user_id, started_at
  )
  values (
    p_booking_id, p_call_type, 'pending', v_room_name, v_user_id,
    v_booking.owner_id, v_vet_user_id, now()
  )
  returning * into v_session;

  return v_session;
end;
$$;

revoke execute on function public.initiate_call(uuid, text) from public, anon;
grant execute on function public.initiate_call(uuid, text) to authenticated, service_role;

-- 6. Foreign key indexes that were created twice: keep the *_fk_idx one
do $$
declare
  r record;
begin
  for r in
    select dup.indexrelid::regclass as name
    from pg_index keep
    join pg_class kc on kc.oid = keep.indexrelid and kc.relname like '%\_fk\_idx'
    join pg_index dup on dup.indrelid = keep.indrelid
      and dup.indexrelid <> keep.indexrelid
      and dup.indkey::text = keep.indkey::text
      and dup.indclass::text = keep.indclass::text
      and dup.indpred is null and keep.indpred is null
      and not dup.indisunique
    join pg_class dc on dc.oid = dup.indexrelid
      and dc.relname = 'idx_' || left(kc.relname, length(kc.relname) - length('_fk_idx'))
  loop
    execute format('drop index if exists %s', r.name);
  end loop;
end;
$$;
