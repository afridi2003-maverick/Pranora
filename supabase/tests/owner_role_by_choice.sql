-- supabase/tests/owner_role_by_choice.sql
-- Only someone who chose to be a pet owner gets that role at sign up

begin;
select plan(9);

create function pg_temp.sign_up(p_n int, p_type text) returns void language sql as $$
  insert into auth.users (id, email, raw_user_meta_data)
  values (('11111111-0a0d-0000-0000-00000000000' || p_n)::uuid, 'role-0a0d-' || p_n || '@pranora.test',
          jsonb_strip_nulls(jsonb_build_object('full_name', 'Role Test', 'account_type', p_type)))
$$;
create function pg_temp.roles(p_n int) returns text language sql as $$
  select coalesce(string_agg(role || '/' || status, ' ' order by role), '') from public.user_roles
  where user_id = ('11111111-0a0d-0000-0000-00000000000' || p_n)::uuid
$$;
create function pg_temp.act_as(p_n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', '11111111-0a0d-0000-0000-00000000000' || p_n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', '11111111-0a0d-0000-0000-00000000000' || p_n, true),
         set_config('role', 'authenticated', true);
$$;

select pg_temp.sign_up(1, 'consumer');
select pg_temp.sign_up(2, 'doctor');
select pg_temp.sign_up(3, null);
select pg_temp.sign_up(4, 'superadmin');
select is(pg_temp.roles(1), 'owner/verified', 'someone who chose pet owner is one');
select is(pg_temp.roles(2), '', 'a doctor is not a pet owner');
select is(pg_temp.roles(3), 'owner/verified', 'an app that sends no choice works as before');
select is(pg_temp.roles(4), '', 'writing an admin role as the account type gives nothing');
select is((select count(*)::int from public.profiles where id::text like '11111111-0a0d-%'), 4, 'everyone has a profile');

select pg_temp.act_as(2);
select lives_ok(
  $$ insert into public.user_roles (user_id, role, status) values ('11111111-0a0d-0000-0000-000000000002', 'owner', 'verified') $$,
  'the doctor can become a pet owner later');
select is(pg_temp.roles(2), 'owner/verified', 'without waiting for an admin');
select throws_ok(
  $$ insert into public.user_roles (user_id, role, status) values ('11111111-0a0d-0000-0000-000000000002', 'vet', 'verified') $$,
  '42501', null, 'but a work role still needs approval');
select throws_ok(
  $$ insert into public.user_roles (user_id, role, status) values ('11111111-0a0d-0000-0000-000000000001', 'owner', 'verified') $$,
  '42501', null, 'and nobody can add a role to another person');

reset role;
select * from finish();
rollback;
