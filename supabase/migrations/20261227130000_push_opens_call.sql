-- ============================================================
-- A push about a waiting call opens that call
--
-- claim_push_jobs also hands out which consultation or booking the call belongs to. The id says
-- nothing by itself: get_call_info still decides who may see the call. A new column needs the
-- function to be dropped and made again, so the rights are given again too.
-- ============================================================

drop function public.claim_push_jobs(integer);

create function public.claim_push_jobs(p_limit integer default 100)
returns table (
  notification_id uuid, device_id uuid, endpoint text, p256dh text, auth_key text,
  locale text, title text, topic text, ttl integer,
  consultation_id text, booking_id text
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  delete from push_queue q where q.expires_at <= now() or (q.attempts >= 5 and q.next_try_at <= now());

  return query
  with due as (
    select q.notification_id, q.device_id
    from push_queue q
    where q.next_try_at <= now()
    order by q.next_try_at
    limit least(greatest(p_limit, 1), 500)
    for update skip locked
  ), claimed as (
    update push_queue q
    set attempts = q.attempts + 1,
        next_try_at = now() + interval '1 minute' * power(2, q.attempts)
    from due
    where q.notification_id = due.notification_id and q.device_id = due.device_id
    returning q.notification_id, q.device_id, q.expires_at
  )
  select c.notification_id, c.device_id, d.endpoint, d.p256dh, d.auth_key,
    case when p.locale::text = 'en' then 'en' else 'bn' end,
    case when p.locale::text = 'en' then coalesce(n.title_en, n.title_bn) else coalesce(n.title_bn, n.title_en) end,
    case when n.data ? 'reminder_id' then 'reminder' else coalesce(n.data ->> 'type', n.data ->> 'screen') end,
    greatest(1, extract(epoch from c.expires_at - now()))::integer,
    case when n.data ->> 'type' = 'call_waiting' then n.data ->> 'consultationId' end,
    case when n.data ->> 'type' = 'call_waiting' then n.data ->> 'bookingId' end
  from claimed c
  join push_devices d on d.id = c.device_id
  join notifications n on n.id = c.notification_id
  join profiles p on p.id = n.user_id
  where n.read_at is null and p.account_status = 'active';
end;
$$;

revoke all on function public.claim_push_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_push_jobs(integer) to service_role;
