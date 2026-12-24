# SQL templates

`examples` and `example_action` are made-up names.

## Table

```sql
create table public.examples (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name_bn text not null check (btrim(name_bn) <> ''),
  name_en text not null check (btrim(name_en) <> ''),
  price numeric(10,2) not null check (price >= 0),
  created_at timestamptz not null default now()
);
create index examples_owner_idx on public.examples (owner_id, created_at desc);

alter table public.examples enable row level security;

create policy "examples: owner reads own"
  on public.examples for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());
```

Add insert, update and delete policies only for people who need them.

## RPC

```sql
create or replace function public.example_action(p_example_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.examples%rowtype;
begin
  if v_uid is null then
    raise exception 'Sign in first';
  end if;

  select * into v_row from public.examples where id = p_example_id for update;
  if not found or v_row.owner_id <> v_uid then
    raise exception 'Not found';
  end if;

  return jsonb_build_object('success', true);
end;
$$;

revoke all on function public.example_action(uuid) from public, anon;
grant execute on function public.example_action(uuid) to authenticated;
```

## pgTAP test

Full example: `supabase/tests/vendor_access.sql`.

```sql
begin;
select no_plan();

insert into auth.users (id) values ('ae000000-0000-0000-0000-000000000001') on conflict (id) do nothing;
insert into public.profiles (id) values ('ae000000-0000-0000-0000-000000000001') on conflict (id) do nothing;

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

select pg_temp.act_as('ae000000-0000-0000-0000-000000000001');
select is_empty($$ select id from public.examples $$, 'a person cannot see someone else''s rows');
select throws_ok($$ select public.example_action(gen_random_uuid()) $$, 'Not found', 'only the owner can do it');

select * from finish();
rollback;
```

A blocked `update` or `delete` under RLS changes no rows and gives no error, so test it with `is_empty(... returning id)`. A blocked `insert` raises `42501`.
