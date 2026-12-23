-- ============================================================
-- Sitting, training, taxi and online consultation prices come from the server
--
-- The client sent the price and the payment status, so either could be anything.
-- ============================================================

create or replace function public.guard_service_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rate integer;
  v_trainer public.trainers;
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Customers can only cancel, and only before the service starts
    if (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at')
       or new.status <> 'cancelled'
       or old.status not in ('pending', 'confirmed', 'cancelled') then
      raise exception 'This booking can only be cancelled before it starts';
    end if;
    return new;
  end if;

  if new.start_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'The start date cannot be in the past';
  end if;
  if new.pet_id is not null and not exists (
    select 1 from public.pets where id = new.pet_id and owner_id = auth.uid() and deleted_at is null
  ) then
    raise exception 'Pet not found';
  end if;

  new.status := 'pending';
  new.payment_status := 'pending';

  if tg_table_name = 'sitting_bookings' then
    if new.duration_hours not between 1 and 720 then
      raise exception 'Invalid duration';
    end if;
    select hourly_rate into v_rate from public.sitters where id = new.sitter_id and is_verified;
    if v_rate is null then
      raise exception 'Sitter not available';
    end if;
    new.total_price := v_rate * new.duration_hours;
  else
    select * into v_trainer from public.trainers where id = new.trainer_id and is_verified;
    if v_trainer.id is null then
      raise exception 'Trainer not available';
    end if;
    new.sessions_completed := 0;
    if new.booking_mode = 'single_session' then
      new.sessions_total := 1;
      new.total_price := v_trainer.session_rate;
    else
      select sessions_count into new.sessions_total from public.training_packages where slug = new.package_type;
      if new.sessions_total is null then
        raise exception 'Training package not available';
      end if;
      new.total_price := v_trainer.package_rate;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_sitting_booking on public.sitting_bookings;
create trigger trg_guard_sitting_booking
  before insert or update on public.sitting_bookings
  for each row execute function public.guard_service_booking();

drop trigger if exists trg_guard_training_booking on public.training_bookings;
create trigger trg_guard_training_booking
  before insert or update on public.training_bookings
  for each row execute function public.guard_service_booking();

-- Taxi rides and consultations are created by their RPCs only
drop policy if exists "pet_taxi_rides: owner can insert" on public.pet_taxi_rides;
drop policy if exists "pet_taxi_rides: owner can update" on public.pet_taxi_rides;
drop policy if exists "online_consultations: owner can insert" on public.online_consultations;
drop policy if exists "online_consultations: owner can update" on public.online_consultations;

-- Mirrors estimatePetTaxiFare in packages/api/src/services/pet-taxi.ts
create or replace function public.pet_taxi_fare(
  p_vehicle_type text, p_distance_km numeric, p_round_trip boolean, p_needs_crate boolean
)
returns integer
language sql
immutable
set search_path = public
as $$
  select (
    round(
      round(
        case p_vehicle_type when 'bike_carrier' then 150 when 'ac_car' then 350 else 600 end
        + p_distance_km * case p_vehicle_type when 'bike_carrier' then 25 when 'ac_car' then 45 else 70 end
      ) * case when p_round_trip then 1.8 else 1 end
    ) + case when p_needs_crate then 80 else 0 end
  )::integer;
$$;

create or replace function public.request_pet_taxi(p_pet_id uuid, p_pickup_address text, p_dropoff_address text, p_vehicle_type text, p_needs_crate boolean, p_round_trip boolean, p_scheduled_at timestamp with time zone, p_estimated_fare_bdt integer, p_payment_method text DEFAULT 'sslcommerz'::text)
 RETURNS pet_taxi_rides
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_ride public.pet_taxi_rides;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_scheduled_at is null or p_scheduled_at < now() - interval '5 minutes' then
    raise exception 'Pickup time cannot be in the past';
  end if;
  if p_pet_id is not null and not exists (
    select 1 from public.pets where id = p_pet_id and owner_id = v_user_id and deleted_at is null
  ) then
    raise exception 'Pet not found';
  end if;
  -- The distance is the customer's estimate, so hold the fare to the 1-100 km tariff
  if p_estimated_fare_bdt is null
     or p_estimated_fare_bdt < public.pet_taxi_fare(p_vehicle_type, 1, p_round_trip, p_needs_crate)
     or p_estimated_fare_bdt > public.pet_taxi_fare(p_vehicle_type, 100, p_round_trip, p_needs_crate) then
    raise exception 'Invalid fare estimate';
  end if;

  insert into public.pet_taxi_rides (
    owner_user_id,
    pet_id,
    pickup_address,
    dropoff_address,
    vehicle_type,
    needs_crate,
    round_trip,
    scheduled_at,
    estimated_fare_bdt,
    payment_method
  )
  values (
    v_user_id,
    p_pet_id,
    p_pickup_address,
    p_dropoff_address,
    p_vehicle_type,
    p_needs_crate,
    p_round_trip,
    p_scheduled_at,
    p_estimated_fare_bdt,
    p_payment_method
  )
  returning * into v_ride;

  return v_ride;
end;
$function$;

create or replace function public.create_online_consultation(p_vet_id uuid, p_pet_id uuid, p_call_mode text, p_chief_complaint text, p_fee_bdt integer, p_scheduled_at timestamp with time zone)
 RETURNS online_consultations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.online_consultations;
  v_fee integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- p_fee_bdt is kept for older app versions; the vet's own fee is what is charged
  select round(consultation_fee)::integer into v_fee
  from public.vets
  where id = p_vet_id and verification = 'verified';
  if v_fee is null then
    raise exception 'This vet is not available for online consultation';
  end if;
  if p_scheduled_at is null or p_scheduled_at < now() - interval '5 minutes' then
    raise exception 'Consultation time cannot be in the past';
  end if;
  if p_pet_id is not null and not exists (
    select 1 from public.pets where id = p_pet_id and owner_id = v_user_id and deleted_at is null
  ) then
    raise exception 'Pet not found';
  end if;

  insert into public.online_consultations (
    owner_user_id,
    vet_id,
    pet_id,
    call_mode,
    chief_complaint,
    fee_bdt,
    scheduled_at,
    transaction_id,
    status
  )
  values (
    v_user_id,
    p_vet_id,
    p_pet_id,
    p_call_mode,
    p_chief_complaint,
    v_fee,
    p_scheduled_at,
    'ONL-' || replace(gen_random_uuid()::text, '-', ''),
    'pending_payment'
  )
  returning * into v_row;

  return v_row;
end;
$function$;
