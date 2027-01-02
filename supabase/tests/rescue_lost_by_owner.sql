-- Only a pet owner may say that a pet is lost.
begin;
select plan(7);

insert into auth.users (id, email) select ('d3000000-0000-0000-0000-00000000000' || n)::uuid, 'lost-' || n || '@pranora.test' from generate_series(1, 3) n;
insert into public.profiles (id, full_name)
  select ('d3000000-0000-0000-0000-00000000000' || n)::uuid, 'Lost ' || n from generate_series(1, 3) n
on conflict (id) do nothing;
-- 1 owner, 2 vet, 3 admin. None of them is anything else
delete from public.user_roles where user_id::text like 'd3000000-%';
insert into public.user_roles (user_id, role, status) values
  ('d3000000-0000-0000-0000-000000000001', 'owner', 'verified'),
  ('d3000000-0000-0000-0000-000000000002', 'vet', 'verified'),
  ('d3000000-0000-0000-0000-000000000003', 'admin', 'verified');

create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'd3000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', 'd3000000-0000-0000-0000-00000000000' || n, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.report(n int, what text) returns void language sql as $$
  insert into public.animal_reports (reporter_id, kind, species, urgency, description, location)
  values (('d3000000-0000-0000-0000-00000000000' || n)::uuid, what::public.animal_report_kind, 'dog', 'low', 'Test',
          st_setsrid(st_makepoint(90.4, 23.8), 4326));
$$;
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.act_as(1);
select lives_ok($$select pg_temp.report(1, 'lost')$$, 'an owner reports a lost pet');
select lives_ok($$select pg_temp.report(1, 'injured')$$, 'and other animals');
select throws_ok($$select pg_temp.report(2, 'found')$$, '42501', null, 'never in the name of someone else');
select pg_temp.act_as(2);
select throws_ok($$select pg_temp.report(2, 'lost')$$, '42501', null, 'a vet cannot report a lost pet');
select lives_ok($$select pg_temp.report(2, 'found')$$, 'but can report a found one');
select throws_ok(
  $$update public.animal_reports set kind = 'lost' where reporter_id = auth.uid()$$,
  '42501', null, 'nor turn it into a lost one'
);
select pg_temp.act_as(3);
select throws_ok($$select pg_temp.report(3, 'lost')$$, '42501', null, 'nor can an admin who owns no pets');

select * from finish();
rollback;
