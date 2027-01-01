-- supabase/tests/remove_unchosen_owner_role.sql
-- 20270101101000 takes the pet owner role only from people with another approved role and no pets

begin;
select plan(6);

create function pg_temp.person(p_n int, p_role text, p_status text) returns void language plpgsql as $$
declare v_id uuid := ('11111111-0b0d-0000-0000-00000000000' || p_n)::uuid;
begin
  insert into auth.users (id, email) values (v_id, 'role-0b0d-' || p_n || '@pranora.test');
  if p_role is not null then
    insert into public.user_roles (user_id, role, status) values (v_id, p_role::user_role, p_status::verification_status);
  end if;
end $$;
create function pg_temp.is_owner(p_n int) returns boolean language sql as $$
  select exists (select 1 from public.user_roles
    where role = 'owner' and user_id = ('11111111-0b0d-0000-0000-00000000000' || p_n)::uuid)
$$;

select pg_temp.person(1, null, null);
select pg_temp.person(2, 'vet', 'verified');
select pg_temp.person(3, 'vet', 'pending');
select pg_temp.person(4, 'rescuer', 'verified');
insert into public.pets (owner_id, name, species) values ('11111111-0b0d-0000-0000-000000000004', 'Milo', 'cat');
select pg_temp.person(5, 'admin', 'verified');
insert into public.pets (id, owner_id, name, species)
values ('de500000-0b0d-4000-8001-000000000001', '11111111-0b0d-0000-0000-000000000005', 'Sample', 'cat');

-- The same statement as in the migration
delete from public.user_roles o
where o.role = 'owner'
  and exists (
    select 1 from public.user_roles w
    where w.user_id = o.user_id and w.role <> 'owner' and w.status = 'verified'
  )
  and not exists (
    -- The sample pets every account on the live site was given for testing do not count
    select 1 from public.pets p
    where p.owner_id = o.user_id and p.id::text not like 'de500000-%'
  );

select ok(pg_temp.is_owner(1), 'someone who is only a pet owner stays one');
select ok(not pg_temp.is_owner(2), 'a vet without pets is no pet owner any more');
select ok(pg_temp.is_owner(3), 'someone whose vet request is waiting keeps the role until then');
select ok(pg_temp.is_owner(4), 'a rescuer who has a pet stays a pet owner');
select ok(not pg_temp.is_owner(5), 'a sample pet does not make an admin a pet owner');
select is((select count(*)::int from public.user_roles where role = 'vet' and user_id::text like '11111111-0b0d-%'), 2, 'the other roles stay');

select * from finish();
rollback;
