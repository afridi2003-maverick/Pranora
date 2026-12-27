-- Push: devices are private, notices are queued for the right devices, and sent once.
begin;
select no_plan();

insert into auth.users (id) values
  ('bd000000-0000-0000-0000-000000000001'), ('bd000000-0000-0000-0000-000000000002')
on conflict (id) do nothing;
insert into public.profiles (id, full_name) values
  ('bd000000-0000-0000-0000-000000000001', 'Rahim'), ('bd000000-0000-0000-0000-000000000002', 'Karim')
on conflict (id) do nothing;

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true), set_config('role', p_role, true);
$$;
create function pg_temp.as_server() returns void language sql as $$
  select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true),
         set_config('request.jwt.claim.role', '', true), set_config('role', 'postgres', true);
$$;
create function pg_temp.save(p_endpoint text) returns void language sql as $$
  select public.save_push_device(p_endpoint, repeat('A', 87), repeat('B', 22));
$$;
create function pg_temp.notice(p_user int, p_data jsonb default '{}') returns void language sql as $$
  insert into public.notifications (user_id, title_bn, title_en, body_en, data)
  values (('bd000000-0000-0000-0000-00000000000' || p_user)::uuid, 'শিরোনাম', 'Title', 'Call 01700000000', p_data);
$$;

-- Devices
select pg_temp.act_as(null, 'anon');
select throws_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/x') $$, '42501', null, 'a visitor cannot add a device');
select pg_temp.act_as('bd000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.save('https://evil.example/x') $$, '23514', null, 'other servers are refused');
select throws_ok($$ select pg_temp.save('https://evil.example/fcm.googleapis.com/') $$, '23514', null, 'also with a push service in the path');
select throws_ok($$ select pg_temp.save('https://fcm.googleapis.com@evil.example/') $$, '23514', null, 'also with one before an @');
select lives_ok($$ select pg_temp.save('https://fcm.googleapis.com/fcm/send/shared') $$, 'Chrome is accepted');
select lives_ok($$ select pg_temp.save('https://updates.push.services.mozilla.com/wpush/v2/a') $$, 'Firefox is accepted');
select lives_ok($$ select pg_temp.save('https://web.push.apple.com/a') $$, 'Safari is accepted');
select lives_ok($$ select pg_temp.save('https://wns2-sg2p.notify.windows.com/w/?token=a') $$, 'Edge is accepted');
select lives_ok($$ select public.save_push_device('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', null, null) $$, 'a phone is accepted without keys');
select throws_ok($$ select pg_temp.save('ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]') $$, '23514', null, 'but not with keys');
select throws_ok($$ select public.save_push_device('ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]x', null, null) $$, '23514', null, 'nor with anything after the token');
select throws_ok($$ select public.save_push_device('https://web.push.apple.com/a2', null, null) $$, '23514', null, 'a browser still needs its keys');
select throws_ok($$ insert into public.push_devices (user_id, endpoint, p256dh, auth_key) values
  ('bd000000-0000-0000-0000-000000000002', 'https://web.push.apple.com/b', repeat('A', 87), repeat('B', 22)) $$,
  '42501', null, 'nobody can add a device for someone else');
select throws_ok($$ select * from public.push_queue $$, '42501', null, 'people cannot read the queue');
select throws_ok($$ select * from public.claim_push_jobs() $$, '42501', null, 'people cannot take jobs from it');

select pg_temp.act_as('bd000000-0000-0000-0000-000000000002');
select is_empty($$ select id from public.push_devices $$, 'devices of others are hidden');
select is_empty($$ delete from public.push_devices returning id $$, 'and cannot be removed');
select throws_ok($$ insert into public.push_settings (user_id) values ('bd000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'settings of others cannot be changed');

-- Queue: a shared phone moves to the next person, with nothing left of the first
select pg_temp.as_server();
delete from public.push_devices where endpoint not like '%/shared';
select pg_temp.notice(1);
select is((select count(*)::int from public.push_queue), 1, 'a notice is queued for the device of that person');
select pg_temp.act_as('bd000000-0000-0000-0000-000000000002');
select pg_temp.save('https://fcm.googleapis.com/fcm/send/shared');
select pg_temp.as_server();
select is((select count(*)::int from public.push_queue), 0, 'the next person does not get what was waiting');
select pg_temp.notice(1);
select is((select count(*)::int from public.push_queue), 0, 'nor later notices');

-- A phone moves between people and gets its notices in the same way
select pg_temp.act_as('bd000000-0000-0000-0000-000000000001');
select public.save_push_device('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', null, null);
select pg_temp.as_server();
select pg_temp.notice(1);
select results_eq($$ select endpoint, p256dh, auth_key from public.claim_push_jobs() $$,
  $$ values ('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', null::text, null::text) $$, 'a notice for a phone is handed out');
select pg_temp.act_as('bd000000-0000-0000-0000-000000000002');
select is_empty($$ delete from public.push_devices where endpoint like 'Expo%' returning id $$, 'the phone of someone else cannot be removed');
select pg_temp.act_as('bd000000-0000-0000-0000-000000000001');
select isnt_empty($$ delete from public.push_devices where endpoint like 'Expo%' returning id $$, 'signing out removes the own phone');
select pg_temp.as_server();
select is((select count(*)::int from public.push_queue), 0, 'and what was waiting for it');

-- Settings
insert into public.push_settings values ('bd000000-0000-0000-0000-000000000002', false, false, false);
select pg_temp.notice(2, '{"reminder_id":"1"}'), pg_temp.notice(2, '{"type":"nearby_lost_found_alert"}'),
       pg_temp.notice(2, '{"type":"announcement"}');
select is((select count(*)::int from public.push_queue), 0, 'kinds that are switched off are not queued');
select pg_temp.notice(2, '{"screen":"booking"}');
select results_eq($$ select locale, title, topic from public.claim_push_jobs() $$,
  $$ values ('bn', 'শিরোনাম', 'booking') $$, 'a booking always is, in the language of the person');
select is_empty($$ select * from public.claim_push_jobs() $$, 'a second run does not take it again');
update public.push_queue set next_try_at = now();
select is((select count(*)::int from public.claim_push_jobs()), 1, 'a push that failed is tried again');
update public.push_queue set next_try_at = now(), attempts = 5;
select is_empty($$ select * from public.claim_push_jobs() $$, 'but not for ever');
select is((select count(*)::int from public.push_queue), 0, 'and leaves the queue');
select pg_temp.notice(2, '{"type":"call_waiting"}');
select ok((select expires_at <= now() + interval '3 minutes' from public.push_queue), 'a call is not announced late');
delete from public.push_queue;
select pg_temp.notice(2, '{"type":"call_waiting","consultationId":"c1"}');
select results_eq($$ select topic, consultation_id, booking_id from public.claim_push_jobs() $$,
  $$ values ('call_waiting', 'c1', null::text) $$, 'a call says which one it is');
delete from public.push_queue;
select pg_temp.notice(2, '{"type":"consult_accepted","consultationId":"c1"}');
select results_eq($$ select topic, consultation_id, booking_id from public.claim_push_jobs() $$,
  $$ values ('consult_accepted', null::text, null::text) $$, 'other notices do not');
delete from public.push_queue;
select pg_temp.notice(2, '{"type":"call_waiting"}');
update public.profiles set account_status = 'blocked' where id = 'bd000000-0000-0000-0000-000000000002';
select is_empty($$ select * from public.claim_push_jobs() $$, 'a blocked account gets nothing');

-- A person keeps at most ten devices, and a broken queue does not stop the notice
select pg_temp.act_as('bd000000-0000-0000-0000-000000000001');
select pg_temp.save('https://web.push.apple.com/' || n) from generate_series(1, 13) as n;
select is((select count(*)::int from public.push_devices), 10, 'ten devices at most');
select pg_temp.as_server();
delete from public.notifications;
alter table public.push_queue rename to push_queue_off;
select pg_temp.notice(1);
select is((select count(*)::int from public.notifications), 1, 'the notice is saved when push fails');

select * from finish();
rollback;
