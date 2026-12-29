-- Admins are told about a business that waits for review, and nobody else is.
begin;
select no_plan();

-- Users: 01 owner, 02 admin, 03 admin and superadmin, 04 suspended admin, 05 admin not approved yet
insert into auth.users (id)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
update public.profiles set account_status = 'suspended' where id = 'ae000000-0000-0000-0000-000000000004';
insert into public.user_roles (user_id, role, status) values
  ('ae000000-0000-0000-0000-000000000002', 'admin', 'verified'),
  ('ae000000-0000-0000-0000-000000000003', 'admin', 'verified'),
  ('ae000000-0000-0000-0000-000000000003', 'superadmin', 'verified'),
  ('ae000000-0000-0000-0000-000000000004', 'admin', 'verified'),
  ('ae000000-0000-0000-0000-000000000005', 'admin', 'pending');

create function pg_temp.notices(p_user int) returns int language sql as $$
  select count(*)::int from public.notifications
  where user_id = ('ae000000-0000-0000-0000-00000000000' || p_user)::uuid
    and data ->> 'type' = 'provider_submitted';
$$;

insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('ae100000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001', 'pet_shop', 'New Shop', '+8801700000001', 'pending'),
  ('ae100000-0000-0000-0000-000000000002', 'ae000000-0000-0000-0000-000000000001', 'groomer', 'Not sent yet', '+8801700000001', 'draft');

select is(pg_temp.notices(2), 1, 'an admin gets one notice, and none for a draft');
select is(pg_temp.notices(3), 1, 'two admin roles still give one notice');
select is(pg_temp.notices(4), 0, 'a suspended admin gets none');
select is(pg_temp.notices(5), 0, 'an admin who is not approved gets none');
select is(pg_temp.notices(1), 0, 'the owner gets none');
select matches((select body_en from public.notifications
  where user_id = 'ae000000-0000-0000-0000-000000000002' and data ->> 'type' = 'provider_submitted'),
  '^New Shop: ', 'the notice names the business');

update public.providers set phone = '+8801700000009' where id = 'ae100000-0000-0000-0000-000000000001';
select is(pg_temp.notices(2), 1, 'an ordinary change is not announced');
update public.providers set verification = 'rejected' where id = 'ae100000-0000-0000-0000-000000000001';
update public.providers set verification = 'pending' where id = 'ae100000-0000-0000-0000-000000000001';
select is(pg_temp.notices(2), 2, 'sending it in again is announced');

select * from finish();
rollback;
