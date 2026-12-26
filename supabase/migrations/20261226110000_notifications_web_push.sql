-- ============================================================
-- Push notifications in the browser
--
-- Every new row in notifications is queued for the devices of that person. The send-push
-- edge function empties the queue: right after the notice is written, and every minute for
-- anything that failed.
--
-- Vault needs two secrets: project_url (https://<ref>.supabase.co) and push_secret, the same
-- value as PUSH_SECRET of the function. Until they exist nothing is sent.
-- ============================================================

create table public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The server calls this address, so only the browsers' own push services are allowed
  endpoint text not null unique check (
    char_length(endpoint) <= 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))/'
  ),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{16,40}$'),
  created_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id, created_at desc);

create table public.push_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  reminders boolean not null default true,
  nearby boolean not null default true,
  announcements boolean not null default true
);

create table public.push_queue (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  device_id uuid not null references public.push_devices (id) on delete cascade,
  attempts smallint not null default 0,
  next_try_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (notification_id, device_id)
);
create index push_queue_due_idx on public.push_queue (next_try_at);
create index push_queue_device_idx on public.push_queue (device_id);

alter table public.push_devices enable row level security;
alter table public.push_settings enable row level security;
alter table public.push_queue enable row level security;

create policy "push_devices: person reads own" on public.push_devices
  for select to authenticated using (user_id = auth.uid());
create policy "push_devices: person deletes own" on public.push_devices
  for delete to authenticated using (user_id = auth.uid());
create policy "push_settings: person manages own" on public.push_settings
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- push_queue has no policy: only the server reads it.
revoke all on public.push_queue from anon, authenticated;
revoke all on public.push_devices, public.push_settings from anon;

-- ------------------------------------------------------------
-- A device belongs to whoever turned notifications on last
-- ------------------------------------------------------------
create or replace function public.save_push_device(p_endpoint text, p_p256dh text, p_auth_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in first';
  end if;

  -- Deleting first also drops what was queued for the previous person
  delete from push_devices where endpoint = p_endpoint;
  insert into push_devices (user_id, endpoint, p256dh, auth_key)
  values (v_uid, p_endpoint, p_p256dh, p_auth_key);

  delete from push_devices
  where user_id = v_uid
    and endpoint <> p_endpoint
    and id not in (
      select id from push_devices
      where user_id = v_uid and endpoint <> p_endpoint
      order by created_at desc
      limit 9
    );
end;
$$;

revoke all on function public.save_push_device(text, text, text) from public, anon;
grant execute on function public.save_push_device(text, text, text) to authenticated;

-- ------------------------------------------------------------
-- Queue
-- ------------------------------------------------------------
create or replace function public.trigger_send_push()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret' limit 1;
  if v_url is null or v_secret is null then
    return;
  end if;

  perform net.http_post(
    url => rtrim(v_url, '/') || '/functions/v1/send-push',
    body => '{}'::jsonb,
    headers => jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret)
  );
end;
$$;

revoke all on function public.trigger_send_push() from public, anon, authenticated;

create or replace function public.queue_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into push_queue (notification_id, device_id, expires_at)
  select n.id, d.id,
    now() + case when n.data ->> 'type' = 'call_waiting' then interval '3 minutes' else interval '12 hours' end
  from new_rows n
  join push_devices d on d.user_id = n.user_id
  left join push_settings s on s.user_id = n.user_id
  where case
    when n.data ->> 'type' = 'nearby_lost_found_alert' then coalesce(s.nearby, true)
    when n.data ->> 'type' = 'announcement' then coalesce(s.announcements, true)
    when n.data ? 'reminder_id' then coalesce(s.reminders, true)
    else true
  end;

  if found then
    perform trigger_send_push();
  end if;
  return null;
exception when others then
  -- A push that cannot be queued must not undo the notice, or the booking behind it
  raise warning 'queue_push failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.queue_push() from public, anon, authenticated;

create trigger trg_queue_push
  after insert on public.notifications
  referencing new table as new_rows
  for each statement execute function public.queue_push();

-- Hands out what is due and books the next try at the same time, so two runs never send the
-- same push. The title is all that leaves the database: it can show on a locked screen, and
-- the text of a notice may hold a phone number.
create or replace function public.claim_push_jobs(p_limit integer default 100)
returns table (
  notification_id uuid, device_id uuid, endpoint text, p256dh text, auth_key text,
  locale text, title text, topic text, ttl integer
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
    greatest(1, extract(epoch from c.expires_at - now()))::integer
  from claimed c
  join push_devices d on d.id = c.device_id
  join notifications n on n.id = c.notification_id
  join profiles p on p.id = n.user_id
  where n.read_at is null and p.account_status = 'active';
end;
$$;

revoke all on function public.claim_push_jobs(integer) from public, anon, authenticated;
grant execute on function public.claim_push_jobs(integer) to service_role;

-- Retries, and anything the first call missed. Calls nobody while the queue is empty.
select cron.schedule('send-push', '* * * * *', $$
  select public.trigger_send_push()
  where exists (select 1 from public.push_queue where next_try_at <= now())
$$);
