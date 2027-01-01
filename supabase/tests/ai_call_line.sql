-- The line for AI voice calls: two places, four people.
begin;

select no_plan();

insert into auth.users (id)
  select ('ca000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('ca000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;

create function pg_temp.turn(n integer) returns integer language sql as $$
  select public.take_ai_call_turn(('ca000000-0000-0000-0000-00000000000' || n)::uuid, 2, 60, false);
$$;
create function pg_temp.leave(n integer) returns void language sql as $$
  select public.leave_ai_call_line(('ca000000-0000-0000-0000-00000000000' || n)::uuid);
$$;
create function pg_temp.run_out(n integer) returns void language sql as $$
  update public.ai_call_line set held_until = clock_timestamp() - interval '1 second'
  where user_id = ('ca000000-0000-0000-0000-00000000000' || n)::uuid;
$$;

select is(pg_temp.turn(1), 0, 'the first person may call');
select is(pg_temp.turn(2), 0, 'the second person may call');
select is(pg_temp.turn(3), 1, 'the third is next');
select is(pg_temp.turn(4), 2, 'the fourth waits behind the third');
select is(pg_temp.turn(4), 2, 'asking again does not move anyone');
select is(pg_temp.turn(1), 0, 'a caller keeps the place');

create function pg_temp.seconds_left(n integer) returns numeric language sql as $$
  select extract(epoch from held_until - clock_timestamp()) from public.ai_call_line
  where user_id = ('ca000000-0000-0000-0000-00000000000' || n)::uuid;
$$;
update public.ai_call_line set held_until = clock_timestamp() + interval '10 seconds' where user_id = 'ca000000-0000-0000-0000-000000000001';
select pg_temp.turn(1);
select ok(pg_temp.seconds_left(1) < 11, 'but not for longer by asking again');
select is(public.take_ai_call_turn('ca000000-0000-0000-0000-000000000001', 2, 330, true), 0, 'the call starts');
select ok(pg_temp.seconds_left(1) > 300, 'and the place is held for the whole call');

select pg_temp.leave(1);
select is(pg_temp.turn(4), 1, 'a free place is not taken by someone further back');
select is(pg_temp.turn(3), 0, 'it goes to the person who waited longest');
select is(pg_temp.turn(4), 1, 'and the line moves up');

select pg_temp.run_out(2);
select is(pg_temp.turn(4), 0, 'a call that ran out frees its place');

select is(pg_temp.turn(1), 1, 'who comes back starts at the end');
select is(pg_temp.turn(2), 2, 'and the next one after that');
select pg_temp.run_out(1);
select is(pg_temp.turn(2), 1, 'someone who stopped waiting is passed over');

select throws_ok(
  $$ select public.take_ai_call_turn(null, 2, 60, false) $$, 'P0001', 'Invalid call line request', 'a person is needed');

select ok(not has_function_privilege('anon', 'public.take_ai_call_turn(uuid, integer, integer, boolean)', 'execute'), 'visitors cannot join by themselves');
select ok(not has_function_privilege('authenticated', 'public.take_ai_call_turn(uuid, integer, integer, boolean)', 'execute'), 'signed-in people cannot join by themselves');
select ok(not has_function_privilege('authenticated', 'public.leave_ai_call_line(uuid)', 'execute'), 'nobody can throw another person out');
select ok(not has_table_privilege('authenticated', 'public.ai_call_line', 'select'), 'nobody can see who is calling');
select ok(has_function_privilege('service_role', 'public.take_ai_call_turn(uuid, integer, integer, boolean)', 'execute'), 'the server can');

-- ---------- Saved chats ----------
insert into public.user_roles (user_id, role, status) values ('ca000000-0000-0000-0000-000000000004', 'admin', 'verified')
on conflict do nothing;
insert into public.ai_conversations (id, user_id) values ('cb000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000001');
insert into public.ai_messages (conversation_id, role, content) values ('cb000000-0000-0000-0000-000000000001', 'user', 'My cat is ill');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('role', 'authenticated', true);
$$;
select pg_temp.act_as('ca000000-0000-0000-0000-000000000001');
select is((select count(*) from public.ai_messages), 1::bigint, 'the owner reads the chat');
select pg_temp.act_as('ca000000-0000-0000-0000-000000000002');
select is((select count(*) from public.ai_messages), 0::bigint, 'another person does not');
delete from public.ai_conversations;
select pg_temp.act_as('ca000000-0000-0000-0000-000000000004');
select is((select count(*) from public.ai_conversations), 0::bigint, 'an admin does not either');
select pg_temp.act_as('ca000000-0000-0000-0000-000000000001');
select is((select count(*) from public.ai_conversations), 1::bigint, 'and another person could not delete it');
delete from public.ai_conversations;
select is((select count(*) from public.ai_messages), 0::bigint, 'the owner deletes it with its messages');
reset role;

select * from finish();
rollback;
