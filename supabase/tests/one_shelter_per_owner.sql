-- One shelter per account (20261228110000_providers_one_shelter_per_owner.sql)

begin;

select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('b1000000-0000-0000-0000-000000000001', 'one-shelter-a@pranora.test', '{"full_name": "Owner A"}'),
  ('b1000000-0000-0000-0000-000000000002', 'one-shelter-b@pranora.test', '{"full_name": "Owner B"}'),
  ('b1000000-0000-0000-0000-000000000003', 'one-shelter-c@pranora.test', '{"full_name": "Owner C"}');

-- Owner C got two before this rule
alter table public.providers disable trigger trg_one_shelter_per_owner;
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('b1100000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000003', 'shelter', 'C first', '1', 'pending'),
  ('b1100000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000003', 'shelter', 'C second', '1', 'pending');
alter table public.providers enable trigger trg_one_shelter_per_owner;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "b1000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);

select lives_ok($$ select public.register_shelter('A first', null, '+8801711223344', null, 'Road 1, Dhaka') $$, 'the first shelter is accepted');
select throws_ok($$ select public.register_shelter('A second', null, '+8801711223344', null, 'Road 1, Dhaka') $$, '23505', 'shelter_already_registered', 'a second one is refused');
select throws_ok($$ insert into public.providers (owner_user_id, type, name_en, phone, verification) values ('b1000000-0000-0000-0000-000000000001', 'shelter', 'A direct', '1', 'pending') $$, '23505', 'shelter_already_registered', 'also when it is added without the function');
select lives_ok($$ insert into public.providers (owner_user_id, type, name_en, phone, verification) values ('b1000000-0000-0000-0000-000000000001', 'pet_shop', 'A shop', '1', 'pending') $$, 'another kind of business is fine');
select throws_ok($$ update public.providers set type = 'shelter' where name_en = 'A shop' $$, '23505', 'shelter_already_registered', 'a shop cannot turn into a second shelter');
select lives_ok($$ update public.providers set phone = '2' where name_en = 'A first' $$, 'the owner can still edit the shelter');

select set_config('request.jwt.claims', '{"sub": "b1000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select lives_ok($$ select public.register_shelter('B first', null, '+8801711223345', null, 'Road 2, Dhaka') $$, 'another person can register one');

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok($$ select public.register_shelter('Nobody', null, '+8801711223346', null, 'Road 3, Dhaka') $$, null, null, 'a signed-out visitor cannot');

reset role;
select set_config('request.jwt.claims', '', true);

-- After a rejection the owner may send in a new request
update public.providers set verification = 'rejected' where name_en = 'A first';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "b1000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select lives_ok($$ select public.register_shelter('A again', null, '+8801711223344', null, 'Road 1, Dhaka') $$, 'a rejected shelter can be sent in again');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ update public.providers set verification = 'pending' where name_en = 'A first' $$, '23505', 'shelter_already_registered', 'the rejected one does not come back beside it');

-- Accounts that have two already are not stuck
select lives_ok($$ update public.providers set verification = 'verified' where name_en = 'C first' $$, 'one of two old shelters can be approved');
select lives_ok($$ update public.providers set verification = 'rejected' where name_en = 'C second' $$, 'and the other rejected');

select * from finish();

rollback;
