-- ============================================================================
-- Bug fix: booking invoice always errored (AUDIT FIND-16)
-- ----------------------------------------------------------------------------
-- get_booking_invoice selected ps.name_en, ps.name_bn and ps.provider_id from
-- provider_services, which has none of those columns, so every invoice lookup
-- failed with "column ps.name_en does not exist". The service name lives in
-- services (via provider_services.service_id) and the provider is resolved via
-- provider_locations. Forward-only.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_booking_invoice(p_booking_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caller_id uuid;
  v_booking record;
  v_provider record;
  v_owner record;
  v_payment record;
  v_inv_num text;
  v_service_name text;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to view invoice';
  end if;

  select b.*,
         s.name_en as svc_name_en, s.name_bn as svc_name_bn,
         ps.price as svc_price, pl.provider_id as provider_id
  into v_booking
  from public.bookings b
  left join public.provider_services ps on ps.id = b.provider_service_id
  left join public.services s on s.id = ps.service_id
  left join public.provider_locations pl on pl.id = b.location_id
  where b.id = p_booking_id;

  if not found then
    raise exception 'Booking not found: %', p_booking_id;
  end if;

  select * into v_provider from public.providers where id = v_booking.provider_id;

  if v_booking.owner_id <> v_caller_id
     and not public.is_admin()
     and coalesce(v_provider.owner_user_id, '00000000-0000-0000-0000-000000000000'::uuid) <> v_caller_id then
    raise exception 'Unauthorized: cannot view invoice for another user''s booking';
  end if;

  select * into v_owner from public.profiles where id = v_booking.owner_id;
  select * into v_payment from public.payments where booking_id = p_booking_id order by created_at desc limit 1;

  v_inv_num := 'INV-' || to_char(coalesce(v_booking.created_at, now()), 'YYMMDD') || '-' || substr(p_booking_id::text, 1, 6);
  v_service_name := coalesce(v_booking.svc_name_bn, v_booking.svc_name_en, 'Veterinary Consultation');

  return jsonb_build_object(
    'invoiceNumber', v_inv_num,
    'bookingId', p_booking_id,
    'date', coalesce(v_booking.starts_at, v_booking.created_at),
    'issuedAt', coalesce(v_booking.created_at, now()),
    'customer', jsonb_build_object(
      'name', coalesce(v_owner.full_name, 'Pet Owner'),
      'phone', v_owner.phone,
      'email', v_owner.email
    ),
    'provider', jsonb_build_object(
      'nameEn', coalesce(v_provider.name_en, 'Pranora Veterinary Care'),
      'nameBn', coalesce(v_provider.name_bn, 'প্রণোরা ভেটেরিনারি সেবা'),
      'phone', v_provider.phone
    ),
    'items', jsonb_build_array(
      jsonb_build_object(
        'description', v_service_name,
        'quantity', 1,
        'unitPrice', coalesce(v_booking.price, v_booking.svc_price, 500),
        'total', coalesce(v_booking.price, v_booking.svc_price, 500)
      )
    ),
    'subtotal', coalesce(v_booking.price, v_booking.svc_price, 500),
    'discount', 0,
    'tax', 0,
    'total', coalesce(v_booking.price, v_booking.svc_price, 500),
    'currency', 'BDT',
    'paymentMethod', coalesce(v_booking.payment_method, 'cash'),
    'paymentStatus', coalesce(v_booking.payment_status, 'pending'),
    'transactionId', v_payment.gateway_tran_id
  );
end;
$function$;
