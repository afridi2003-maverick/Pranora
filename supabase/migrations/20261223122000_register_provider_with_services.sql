-- The sign-up form collected services and prices, but registration never stored them,
-- so a new clinic had nothing to book. Registration and services now save together.
create or replace function public.register_provider_with_services(
  p_provider jsonb,
  p_services jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_was_verified boolean;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_provider ->> 'latitude' is null or p_provider ->> 'longitude' is null then
    raise exception 'Location is required';
  end if;

  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'provider' and status = 'verified'
  ) into v_was_verified;

  v_result := public.register_provider(
    p_type => (p_provider ->> 'type')::public.provider_type,
    p_name_en => p_provider ->> 'name_en',
    p_name_bn => p_provider ->> 'name_bn',
    p_phone => p_provider ->> 'phone',
    p_email => p_provider ->> 'email',
    p_trade_license_no => p_provider ->> 'trade_license_no',
    p_website => p_provider ->> 'website',
    p_address_en => p_provider ->> 'address_en',
    p_address_bn => p_provider ->> 'address_bn',
    p_latitude => (p_provider ->> 'latitude')::double precision,
    p_longitude => (p_provider ->> 'longitude')::double precision,
    p_upazila_id => (p_provider ->> 'upazila_id')::integer,
    p_is_24h => coalesce((p_provider ->> 'is_24h')::boolean, false),
    p_has_emergency => coalesce((p_provider ->> 'has_emergency')::boolean, false),
    p_offers_home_visit => coalesce((p_provider ->> 'offers_home_visit')::boolean, false),
    p_cancel_cutoff_hours => coalesce((p_provider ->> 'cancel_cutoff_hours')::smallint, 2::smallint),
    p_species_treated => array(
      select jsonb_array_elements_text(p_provider -> 'species_treated')::public.species_type
    ),
    p_hours => coalesce(p_provider -> 'hours', '[]'::jsonb),
    p_documents => array(select jsonb_array_elements_text(p_provider -> 'documents'))
  );

  insert into public.provider_services (location_id, service_id, price, duration_min)
  select (v_result ->> 'locationId')::uuid, s.id, x.price, x.duration_min
  from jsonb_to_recordset(p_services) as x(service_id integer, price numeric, duration_min smallint)
  join public.services s on s.id = x.service_id and s.is_active
  where x.price >= 0;

  -- Opening a second business must not undo an earlier verification.
  if v_was_verified then
    update public.user_roles set status = 'verified'
    where user_id = auth.uid() and role = 'provider';
  end if;

  return v_result;
end;
$$;

revoke all on function public.register_provider_with_services(jsonb, jsonb) from public, anon;
grant execute on function public.register_provider_with_services(jsonb, jsonb) to authenticated;
