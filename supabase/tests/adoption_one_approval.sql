-- Only one person can be approved for an animal, and their handover is never replaced.
begin;
select no_plan();

-- 1 poster, 2 first applicant, 3 second applicant, 4 stranger with the shelter role, 5 third applicant
insert into auth.users (id) select ('ad000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id, full_name) select ('ad000000-0000-0000-0000-00000000000' || n)::uuid, 'Person ' || n from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('ad000000-0000-0000-0000-000000000004', 'shelter', 'verified');
insert into public.divisions (id, name_bn, name_en) values (1, 'ক', 'A') on conflict do nothing;
insert into public.districts (id, division_id, name_bn, name_en) values (1, 1, 'ক', 'A') on conflict do nothing;
insert into public.pets (id, owner_id, name, species) values
  ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-000000000001', 'Milo', 'dog'),
  ('ad000000-0000-0000-0000-0000000000a2', 'ad000000-0000-0000-0000-000000000001', 'Luna', 'cat');
insert into public.adoption_listings (id, pet_id, posted_by, species, district_id, status) values
  ('ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-000000000001', 'dog', 1, 'available'),
  ('ad000000-0000-0000-0000-0000000000b2', 'ad000000-0000-0000-0000-0000000000a2', 'ad000000-0000-0000-0000-000000000001', 'cat', 1, 'withdrawn');
insert into public.adoption_applications (id, listing_id, applicant_id, reason) values
  ('ad000000-0000-0000-0000-0000000000c1', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-000000000002', 'A calm home'),
  ('ad000000-0000-0000-0000-0000000000c2', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-000000000003', 'A big garden'),
  ('ad000000-0000-0000-0000-0000000000c3', 'ad000000-0000-0000-0000-0000000000b2', 'ad000000-0000-0000-0000-000000000002', 'A calm home'),
  ('ad000000-0000-0000-0000-0000000000c4', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-000000000005', 'Two children');

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true), set_config('role', p_role, true);
$$;
create function pg_temp.decide(p_application text, p_approve boolean) returns boolean language sql as $$
  select public.decide_adoption_application(('ad000000-0000-0000-0000-0000000000' || p_application)::uuid, p_approve);
$$;

select pg_temp.act_as(null, 'anon');
select throws_ok($$ select pg_temp.decide('c1', true) $$, null, null, 'a visitor cannot approve');
select pg_temp.act_as('ad000000-0000-0000-0000-000000000002');
select throws_like($$ select pg_temp.decide('c1', true) $$, 'Unauthorized%', 'an applicant cannot approve themselves');
select pg_temp.act_as('ad000000-0000-0000-0000-000000000004');
select throws_like($$ select pg_temp.decide('c1', true) $$, 'Unauthorized%', 'another shelter cannot approve');

select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select throws_like($$ select pg_temp.decide('c3', true) $$, 'Cannot approve: this listing is withdrawn', 'a withdrawn listing cannot be approved');
select is(pg_temp.decide('c1', true), true, 'the poster approves the first person');
select throws_like($$ select pg_temp.decide('c2', true) $$, 'Cannot approve: someone else%', 'a second person is refused');

select is(pg_temp.decide('c4', false), false, 'other people can still be told no');

reset role;
select is((select status::text from public.adoption_applications where id = 'ad000000-0000-0000-0000-0000000000c2'), 'submitted', 'the refused approval changed nothing');
select is((select status::text from public.adoption_applications where id = 'ad000000-0000-0000-0000-0000000000c4'), 'rejected', 'and the no is saved');
select is((select to_user_id from public.adoption_handovers where listing_id = 'ad000000-0000-0000-0000-0000000000b1'), 'ad000000-0000-0000-0000-000000000002'::uuid, 'the handover still belongs to the first person');

-- Both sides confirm, so the adoption is finished
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select public.confirm_handover(id) from public.adoption_handovers where listing_id = 'ad000000-0000-0000-0000-0000000000b1';
select pg_temp.act_as('ad000000-0000-0000-0000-000000000002');
select public.confirm_handover(id) from public.adoption_handovers where listing_id = 'ad000000-0000-0000-0000-0000000000b1';
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.decide('c2', true) $$, null, null, 'nor after the adoption is finished');

reset role;
select results_eq(
  $$ select to_user_id, completed_at is not null from public.adoption_handovers where listing_id = 'ad000000-0000-0000-0000-0000000000b1' $$,
  $$ values ('ad000000-0000-0000-0000-000000000002'::uuid, true) $$, 'the finished handover is untouched');
select is((select status::text from public.adoption_listings where id = 'ad000000-0000-0000-0000-0000000000b1'), 'adopted', 'and the listing stays adopted');

select * from finish();
rollback;
