-- An owner can delete a pet. Nobody else can, and nobody else sees it afterwards.
begin;
select no_plan();

insert into auth.users (id) values
  ('bf000000-0000-0000-0000-000000000001'), ('bf000000-0000-0000-0000-000000000002')
on conflict (id) do nothing;
insert into public.profiles (id, full_name) values
  ('bf000000-0000-0000-0000-000000000001', 'Owner'), ('bf000000-0000-0000-0000-000000000002', 'Vet')
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('bf000000-0000-0000-0000-000000000002', 'vet', 'verified');
insert into public.pets (id, owner_id, name, species) values
  ('bf000000-0000-0000-0000-0000000000a1', 'bf000000-0000-0000-0000-000000000001', 'Milo', 'dog'),
  ('bf000000-0000-0000-0000-0000000000a2', 'bf000000-0000-0000-0000-000000000001', 'Luna', 'cat');

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true), set_config('role', p_role, true);
$$;
create function pg_temp.remove_milo() returns integer language plpgsql as $$
declare
  v_count integer;
begin
  update public.pets set deleted_at = now()
  where id = 'bf000000-0000-0000-0000-0000000000a1' and deleted_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

select pg_temp.act_as(null, 'anon');
select is_empty($$ select id from public.pets where owner_id = 'bf000000-0000-0000-0000-000000000001' $$, 'a visitor sees no pets');
select is(pg_temp.remove_milo(), 0, 'and deletes none');

select pg_temp.act_as('bf000000-0000-0000-0000-000000000002');
select is_empty($$ select id from public.pets where owner_id = 'bf000000-0000-0000-0000-000000000001' $$, 'a vet who does not treat the pet does not see it');
select is(pg_temp.remove_milo(), 0, 'and cannot delete it');

select pg_temp.act_as('bf000000-0000-0000-0000-000000000001');
select is(pg_temp.remove_milo(), 1, 'the owner can delete a pet');
select results_eq(
  $$ select name from public.pets where owner_id = 'bf000000-0000-0000-0000-000000000001' and deleted_at is null $$,
  $$ values ('Luna') $$, 'only the other pet is left in the list');
select is_empty(
  $$ update public.pets set name = 'Back', deleted_at = null where id = 'bf000000-0000-0000-0000-0000000000a1' returning id $$,
  'a deleted pet cannot be changed or brought back');
select throws_ok(
  $$ update public.pets set owner_id = 'bf000000-0000-0000-0000-000000000002' where id = 'bf000000-0000-0000-0000-0000000000a2' $$,
  '42501', null, 'giving a pet away still needs the transfer');

select pg_temp.act_as('bf000000-0000-0000-0000-000000000002');
select is_empty($$ select id from public.pets where id = 'bf000000-0000-0000-0000-0000000000a1' $$, 'nobody else sees the deleted pet');

select * from finish();
rollback;
