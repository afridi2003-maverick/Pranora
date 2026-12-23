-- ============================================================
-- Super admin
--
-- Until now any admin could make someone else an admin, or suspend or delete
-- another admin. The admin API uses the service key, which skips row level
-- security, so the rules live in triggers that apply to every caller.
--
-- Only an active super admin may change an admin's or super admin's role or
-- account, never their own, and one active super admin must always remain.
-- The first one is added by the database owner: docs/superadmin-setup.md
-- ============================================================

-- ------------------------------------------------------------
-- 1. Who is an admin. A suspended or blocked admin loses access at once.
-- ------------------------------------------------------------
create or replace function public.active_account_has_role(p_user_id uuid, p_roles public.user_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = p_user_id
      and ur.role = any (p_roles)
      and ur.status = 'verified'
      and p.account_status = 'active'
      and not p.is_blocked
  );
$$;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.active_account_has_role(auth.uid(), array['superadmin']::public.user_role[]);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.active_account_has_role(auth.uid(), array['admin', 'superadmin']::public.user_role[]);
$$;

create or replace function public.is_admin(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.active_account_has_role(target_user_id, array['admin', 'superadmin']::public.user_role[]);
$$;

revoke all on function public.active_account_has_role(uuid, public.user_role[]) from public, anon, authenticated;
revoke all on function public.is_superadmin() from public, anon;
grant execute on function public.is_superadmin() to authenticated;

-- ------------------------------------------------------------
-- 2. Helpers for the guards
-- ------------------------------------------------------------

-- True only for someone working directly in the database, such as the SQL editor.
-- API requests connect as another login, whatever key they carry.
create or replace function public.is_database_owner_session()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.role(), '') not in ('anon', 'authenticated', 'service_role')
     and pg_has_role(session_user, 'postgres', 'member');
$$;

create or replace function public.another_active_superadmin_exists(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.role = 'superadmin'
      and ur.user_id <> p_user_id
      and public.active_account_has_role(ur.user_id, array['superadmin']::public.user_role[])
  );
$$;

-- Admin changes run one at a time. Otherwise two super admins could remove each
-- other in the same moment and leave none.
create or replace function public.lock_admin_changes()
returns void
language sql
security definer
set search_path = public
as $$
  select pg_advisory_xact_lock(hashtext('pranora.admin_changes'));
$$;

revoke all on function public.is_database_owner_session() from public, anon, authenticated;
revoke all on function public.another_active_superadmin_exists(uuid) from public, anon, authenticated;
revoke all on function public.lock_admin_changes() from public, anon, authenticated;

-- ------------------------------------------------------------
-- 3. Guard on admin roles, for every caller including the service key
-- ------------------------------------------------------------
create or replace function public.protect_admin_roles()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_roles constant public.user_role[] := array['admin', 'superadmin'];
  v_keeps_superadmin boolean := false;
begin
  if not (
    (tg_op <> 'INSERT' and old.role = any (v_admin_roles))
    or (tg_op <> 'DELETE' and new.role = any (v_admin_roles))
  ) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  perform public.lock_admin_changes();

  if not public.is_database_owner_session() then
    if auth.uid() is null or not public.is_superadmin() then
      raise exception 'only_superadmin' using errcode = '42501';
    end if;
    if (tg_op <> 'INSERT' and old.user_id = auth.uid())
       or (tg_op <> 'DELETE' and new.user_id = auth.uid()) then
      raise exception 'cannot_change_self' using errcode = '42501';
    end if;
  end if;

  if tg_op <> 'INSERT' and old.role = 'superadmin' and old.status = 'verified' then
    if tg_op = 'UPDATE' then
      v_keeps_superadmin := new.role = 'superadmin'
        and new.status = 'verified'
        and new.user_id = old.user_id;
    end if;
    if not v_keeps_superadmin and not public.another_active_superadmin_exists(old.user_id) then
      raise exception 'last_superadmin' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.protect_admin_roles() from public, anon, authenticated;

drop trigger if exists trg_protect_admin_roles on public.user_roles;
create trigger trg_protect_admin_roles
  before insert or update or delete on public.user_roles
  for each row execute function public.protect_admin_roles();

-- ------------------------------------------------------------
-- 4. Guard on admins' accounts
-- ------------------------------------------------------------
create or replace function public.protect_admin_accounts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.user_roles
    where user_id = old.id and role in ('admin', 'superadmin')
  ) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    raise exception 'remove_admin_role_first' using errcode = '42501';
  end if;

  if new.account_status is distinct from old.account_status
     or new.is_blocked is distinct from old.is_blocked then
    perform public.lock_admin_changes();

    if not public.is_database_owner_session() then
      -- set_admin_account_status() sets this flag after it has checked for a reason
      if auth.uid() is null
         or not public.is_superadmin()
         or coalesce(current_setting('pranora.admin_change', true), '') <> 'on' then
        raise exception 'only_superadmin' using errcode = '42501';
      end if;
      if auth.uid() = old.id then
        raise exception 'cannot_change_self' using errcode = '42501';
      end if;
    end if;

    if (new.account_status <> 'active' or new.is_blocked)
       and public.active_account_has_role(old.id, array['superadmin']::public.user_role[])
       and not public.another_active_superadmin_exists(old.id) then
      raise exception 'last_superadmin' using errcode = '42501';
    end if;
  elsif auth.uid() is not null and auth.uid() <> old.id and not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_admin_accounts() from public, anon, authenticated;

drop trigger if exists trg_protect_admin_accounts on public.profiles;
create trigger trg_protect_admin_accounts
  before update or delete on public.profiles
  for each row execute function public.protect_admin_accounts();

-- ------------------------------------------------------------
-- 5. Row level security: admins manage ordinary roles only. Admin roles change
--    through change_admin_role(), which asks for a reason.
-- ------------------------------------------------------------
drop policy if exists "user_roles: admin manage all" on public.user_roles;

drop policy if exists "user_roles: insert request or admin" on public.user_roles;
create policy "user_roles: insert request or admin"
  on public.user_roles for insert
  with check (
    (
      user_id = (select auth.uid())
      and verified_by is null
      and verified_at is null
      and (
        (role = 'owner' and status = 'verified')
        or (role not in ('owner', 'admin', 'superadmin') and status = 'pending')
      )
    )
    or ((select public.is_admin()) and role not in ('admin', 'superadmin'))
  );

drop policy if exists "user_roles: update admin only" on public.user_roles;
create policy "user_roles: update admin only"
  on public.user_roles for update
  using ((select public.is_admin()) and role not in ('admin', 'superadmin'))
  with check ((select public.is_admin()) and role not in ('admin', 'superadmin'));

drop policy if exists "user_roles: delete own pending or admin" on public.user_roles;
create policy "user_roles: delete own pending or admin"
  on public.user_roles for delete
  using (
    role not in ('admin', 'superadmin')
    and ((user_id = (select auth.uid()) and status = 'pending') or (select public.is_admin()))
  );

-- ------------------------------------------------------------
-- 6. The two ways a super admin changes another admin
-- ------------------------------------------------------------
create or replace function public.check_admin_change(p_user_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.lock_admin_changes();
  if auth.uid() is null or not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 10 and 500 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.check_admin_change(uuid, text) from public, anon, authenticated;

create or replace function public.change_admin_role(
  p_user_id uuid,
  p_role public.user_role,
  p_action text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.check_admin_change(p_user_id, p_reason);

  if p_role is null or p_role not in ('admin', 'superadmin') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;

  if p_action = 'grant' then
    if exists (
      select 1 from public.profiles
      where id = p_user_id and (account_status <> 'active' or is_blocked)
    ) then
      raise exception 'account_not_active' using errcode = '22023';
    end if;
    insert into public.user_roles (user_id, role, status, verified_by, verified_at)
    values (p_user_id, p_role, 'verified', auth.uid(), now())
    on conflict (user_id, role) do update
      set status = 'verified', verified_by = excluded.verified_by, verified_at = excluded.verified_at;
  elsif p_action = 'remove' then
    delete from public.user_roles where user_id = p_user_id and role = p_role;
    if not found then
      raise exception 'role_not_found' using errcode = 'P0002';
    end if;
  else
    raise exception 'invalid_action' using errcode = '22023';
  end if;

  insert into public.audit_logs (actor_id, action, table_name, record_id, new_data)
  values (
    auth.uid(),
    case p_action when 'grant' then 'ADMIN_ROLE_GRANT' else 'ADMIN_ROLE_REMOVE' end,
    'user_roles',
    p_user_id,
    jsonb_build_object('role', p_role, 'reason', btrim(p_reason))
  );
end;
$$;

create or replace function public.set_admin_account_status(
  p_user_id uuid,
  p_status text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before text;
begin
  perform public.check_admin_change(p_user_id, p_reason);

  if p_status is null or p_status not in ('active', 'suspended') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.user_roles
    where user_id = p_user_id and role in ('admin', 'superadmin')
  ) then
    raise exception 'not_an_admin' using errcode = 'P0002';
  end if;

  select account_status into v_before from public.profiles where id = p_user_id;

  perform set_config('pranora.admin_change', 'on', true);
  update public.profiles
  set account_status = p_status,
      is_blocked = case when p_status = 'active' then false else is_blocked end
  where id = p_user_id;
  perform set_config('pranora.admin_change', '', true);

  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    case p_status when 'active' then 'ADMIN_RESTORE' else 'ADMIN_SUSPEND' end,
    'profiles',
    p_user_id,
    jsonb_build_object('account_status', v_before),
    jsonb_build_object('account_status', p_status, 'reason', btrim(p_reason))
  );
end;
$$;

revoke all on function public.change_admin_role(uuid, public.user_role, text, text) from public, anon;
revoke all on function public.set_admin_account_status(uuid, text, text) from public, anon;
grant execute on function public.change_admin_role(uuid, public.user_role, text, text) to authenticated;
grant execute on function public.set_admin_account_status(uuid, text, text) to authenticated;
