-- ============================================================
-- Auth-First Gating, RBAC Hardening & Complete Admin Panel
-- 1. Profile account_status / suspend / block / activity tracking
-- 2. Announcements broadcast table + RLS
-- 3. Auth-only SELECT RLS enforcement (no anon/guest data exposure)
-- 4. Admin Dashboard, User Management, Content Management & Audit RPCs
-- 5. First Admin bootstrap helper & default system settings
-- ============================================================

-- 1. Profile lifecycle & moderation tracking
alter table public.profiles
  add column if not exists account_status text not null default 'active'
    check (account_status in ('active', 'suspended', 'blocked')),
  add column if not exists suspended_reason text,
  add column if not exists blocked_at timestamptz,
  add column if not exists last_active_at timestamptz;

update public.profiles
set account_status = 'blocked'
where is_blocked = true
  and account_status = 'active';

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_blocked = false
      and account_status = 'active'
  );
$$;

grant execute on function public.is_active_user() to authenticated, service_role;

create or replace function public.guard_profile_moderation_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_privileged boolean := auth.role() = 'service_role' or public.is_admin();
begin
  if not v_privileged then
    new.is_blocked := old.is_blocked;
    new.account_status := old.account_status;
    new.suspended_reason := old.suspended_reason;
    new.blocked_at := old.blocked_at;
  end if;

  if new.is_blocked = true and new.account_status = 'active' then
    new.account_status := 'blocked';
  elsif new.account_status = 'active' then
    new.is_blocked := false;
    new.blocked_at := null;
    new.suspended_reason := null;
  elsif new.account_status in ('blocked', 'suspended') then
    new.is_blocked := (new.account_status = 'blocked');
    if new.blocked_at is null then
      new.blocked_at := now();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_moderation on public.profiles;
create trigger trg_guard_profile_moderation
  before update on public.profiles
  for each row execute function public.guard_profile_moderation_columns();

-- 2. Announcements table (Admin broadcast notifications)
create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title_bn   text not null,
  title_en   text not null,
  body_bn    text not null,
  body_en    text not null,
  audience   text not null default 'all'
    check (audience in ('all', 'owner', 'rescuer', 'shelter', 'adoption_lister', 'vet', 'provider')),
  sent_count integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists announcements_created_at_idx
  on public.announcements (created_at desc);

alter table public.announcements enable row level security;

drop policy if exists "announcements: authenticated read" on public.announcements;
create policy "announcements: authenticated read"
  on public.announcements for select
  to authenticated
  using (true);

drop policy if exists "announcements: admin insert" on public.announcements;
create policy "announcements: admin insert"
  on public.announcements for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "announcements: admin delete" on public.announcements;
create policy "announcements: admin delete"
  on public.announcements for delete
  to authenticated
  using (public.is_admin());

-- Attach audit triggers to announcements, profiles, adoption_listings, products
drop trigger if exists trg_audit_announcements on public.announcements;
create trigger trg_audit_announcements
  after insert or update or delete on public.announcements
  for each row execute function public.audit_row_change();

drop trigger if exists trg_audit_profiles on public.profiles;
create trigger trg_audit_profiles
  after update or delete on public.profiles
  for each row execute function public.audit_row_change();

drop trigger if exists trg_audit_adoption_listings on public.adoption_listings;
create trigger trg_audit_adoption_listings
  after insert or update or delete on public.adoption_listings
  for each row execute function public.audit_row_change();

drop trigger if exists trg_audit_products on public.products;
create trigger trg_audit_products
  after insert or update or delete on public.products
  for each row execute function public.audit_row_change();

-- 3. Default system settings (Maintenance mode & Registration toggle)
insert into public.app_config (key, value) values
  ('system.maintenance_mode', 'false'),
  ('feature.registration_enabled', 'true')
on conflict (key) do nothing;

-- 4. Auth-First RLS hardening: require authenticated JWT for core read policies
drop policy if exists "divisions public read" on public.divisions;
create policy "divisions: authenticated read"
  on public.divisions for select
  to authenticated
  using (true);

drop policy if exists "districts public read" on public.districts;
create policy "districts: authenticated read"
  on public.districts for select
  to authenticated
  using (true);

drop policy if exists "upazilas public read" on public.upazilas;
create policy "upazilas: authenticated read"
  on public.upazilas for select
  to authenticated
  using (true);

drop policy if exists "service_categories: public read" on public.service_categories;
create policy "service_categories: authenticated read"
  on public.service_categories for select
  to authenticated
  using (true);

drop policy if exists "services: public read" on public.services;
create policy "services: authenticated read"
  on public.services for select
  to authenticated
  using (true);

drop policy if exists "breeds: public read" on public.breeds;
create policy "breeds: authenticated read"
  on public.breeds for select
  to authenticated
  using (true);

drop policy if exists "vaccine_templates: public read" on public.vaccine_templates;
create policy "vaccine_templates: authenticated read"
  on public.vaccine_templates for select
  to authenticated
  using (true);

drop policy if exists "providers: public read verified or own" on public.providers;
create policy "providers: authenticated read verified or own"
  on public.providers for select
  to authenticated
  using (verification = 'verified' or owner_user_id = auth.uid() or public.is_admin());

drop policy if exists "provider_locations: public read verified or own" on public.provider_locations;
create policy "provider_locations: authenticated read verified or own"
  on public.provider_locations for select
  to authenticated
  using (
    public.is_admin() or
    exists (
      select 1 from public.providers p
      where p.id = provider_locations.provider_id
        and (p.verification = 'verified' or p.owner_user_id = auth.uid())
    )
  );

drop policy if exists "provider_services: read verified or own" on public.provider_services;
create policy "provider_services: authenticated read verified or own"
  on public.provider_services for select
  to authenticated
  using (
    public.is_admin() or
    exists (
      select 1 from public.providers p
      where p.id = provider_services.provider_id
        and (p.verification = 'verified' or p.owner_user_id = auth.uid())
    )
  );

drop policy if exists "adoption_listings_select_public" on public.adoption_listings;
create policy "adoption_listings: authenticated select"
  on public.adoption_listings for select
  to authenticated
  using (status = 'available' or posted_by = auth.uid() or public.is_admin());

drop policy if exists "products: public view active" on public.products;
create policy "products: authenticated select active or admin"
  on public.products for select
  to authenticated
  using (
    is_active = true or
    public.is_admin() or
    exists (
      select 1 from public.providers p
      where p.id = products.provider_id
        and p.owner_user_id = auth.uid()
    )
  );

drop policy if exists "reviews: public read active" on public.reviews;
create policy "reviews: authenticated read active"
  on public.reviews for select
  to authenticated
  using (is_hidden = false or author_id = auth.uid() or public.is_admin());

drop policy if exists "Articles are publicly readable when published" on public.articles;
create policy "articles: authenticated read published"
  on public.articles for select
  to authenticated
  using ((published_at is not null and published_at <= now()) or public.is_admin());

drop policy if exists "Admins can manage articles" on public.articles;
create policy "Admins can manage articles"
  on public.articles for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Verified trainers are readable by all" on public.trainers;
create policy "trainers: authenticated read verified"
  on public.trainers for select
  to authenticated
  using (is_verified = true or auth.uid() = user_id or public.is_admin());

drop policy if exists "Training packages are readable by all" on public.training_packages;
create policy "training_packages: authenticated read"
  on public.training_packages for select
  to authenticated
  using (true);

drop policy if exists "Verified sitters are readable by all" on public.pet_sitters;
create policy "sitters: authenticated read verified"
  on public.pet_sitters for select
  to authenticated
  using (is_verified = true or auth.uid() = user_id or public.is_admin());

-- 5. Admin Dashboard & Management RPCs
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now           timestamptz := now();
  v_today_start   timestamptz := date_trunc('day', now());
  v_week_start    timestamptz := now() - interval '7 days';
  v_total_users   integer;
  v_new_today     integer;
  v_new_week      integer;
  v_active_users  integer;
  v_blocked_users integer;
  v_pending_roles integer;
  v_open_reports  integer;
  v_urgent_rescue integer;
  v_total_bookings integer;
  v_total_orders  integer;
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Permission denied: admin role required';
  end if;

  select count(*) into v_total_users from public.profiles;
  select count(*) into v_new_today from public.profiles where created_at >= v_today_start;
  select count(*) into v_new_week from public.profiles where created_at >= v_week_start;
  select count(*) into v_active_users
  from public.profiles
  where account_status = 'active'
    and is_blocked = false
    and coalesce(last_active_at, updated_at, created_at) >= v_now - interval '7 days';
  select count(*) into v_blocked_users
  from public.profiles
  where is_blocked = true or account_status in ('blocked', 'suspended');

  select count(*) into v_pending_roles
  from public.user_roles
  where status = 'pending' and role not in ('owner', 'admin');

  select count(*) into v_open_reports
  from public.content_reports
  where status in ('open', 'in_review');

  select count(*) into v_urgent_rescue
  from public.animal_reports
  where status = 'submitted' and urgency in ('critical', 'high');

  select count(*) into v_total_bookings from public.bookings;
  select count(*) into v_total_orders from public.orders;

  return jsonb_build_object(
    'totalUsers', v_total_users,
    'newUsersToday', v_new_today,
    'newUsersWeek', v_new_week,
    'activeUsers', v_active_users,
    'blockedUsers', v_blocked_users,
    'pendingVerifications', v_pending_roles,
    'openReports', v_open_reports,
    'urgentRescues', v_urgent_rescue,
    'totalBookings', v_total_bookings,
    'totalOrders', v_total_orders
  );
end;
$$;

revoke all on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated, service_role;

create or replace function public.admin_update_user_status(
  p_user_id uuid,
  p_status  text,
  p_reason  text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Permission denied: admin role required';
  end if;

  if p_status not in ('active', 'suspended', 'blocked') then
    raise exception 'Invalid status: %', p_status;
  end if;

  if p_user_id = v_caller and p_status <> 'active' then
    raise exception 'Admins cannot block or suspend their own account';
  end if;

  update public.profiles
  set account_status = p_status,
      is_blocked = (p_status = 'blocked'),
      suspended_reason = case when p_status = 'active' then null else nullif(trim(coalesce(p_reason, '')), '') end,
      blocked_at = case when p_status = 'active' then null else now() end,
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'User profile not found';
  end if;

  return jsonb_build_object('success', true, 'userId', p_user_id, 'accountStatus', p_status);
end;
$$;

revoke all on function public.admin_update_user_status(uuid, text, text) from public, anon;
grant execute on function public.admin_update_user_status(uuid, text, text) to authenticated, service_role;

create or replace function public.admin_set_user_role(
  p_user_id uuid,
  p_role    user_role,
  p_status  verification_status default 'verified'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Permission denied: admin role required';
  end if;

  if p_user_id = v_caller and p_role = 'admin' and p_status <> 'verified' then
    raise exception 'Admins cannot demote their own admin role';
  end if;

  insert into public.user_roles (user_id, role, status, verified_by, verified_at)
  values (
    p_user_id,
    p_role,
    p_status,
    case when p_status = 'verified' then v_caller else null end,
    case when p_status = 'verified' then now() else null end
  )
  on conflict (user_id, role) do update
  set status = excluded.status,
      verified_by = excluded.verified_by,
      verified_at = excluded.verified_at;

  return jsonb_build_object('success', true, 'userId', p_user_id, 'role', p_role, 'status', p_status);
end;
$$;

revoke all on function public.admin_set_user_role(uuid, user_role, verification_status) from public, anon;
grant execute on function public.admin_set_user_role(uuid, user_role, verification_status) to authenticated, service_role;

create or replace function public.admin_broadcast_announcement(
  p_title_bn text,
  p_title_en text,
  p_body_bn  text,
  p_body_en  text,
  p_audience text default 'all'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller         uuid := auth.uid();
  v_announcement_id uuid;
  v_sent_count     integer := 0;
begin
  if auth.role() <> 'service_role' and not public.is_admin() then
    raise exception 'Permission denied: admin role required';
  end if;

  if length(trim(coalesce(p_title_en, ''))) = 0 or length(trim(coalesce(p_body_en, ''))) = 0 then
    raise exception 'Title and message body are required';
  end if;

  insert into public.announcements (title_bn, title_en, body_bn, body_en, audience, created_by)
  values (
    coalesce(nullif(trim(p_title_bn), ''), trim(p_title_en)),
    trim(p_title_en),
    coalesce(nullif(trim(p_body_bn), ''), trim(p_body_en)),
    trim(p_body_en),
    coalesce(nullif(p_audience, ''), 'all'),
    v_caller
  )
  returning id into v_announcement_id;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  select
    p.id,
    coalesce(nullif(trim(p_title_bn), ''), trim(p_title_en)),
    trim(p_title_en),
    coalesce(nullif(trim(p_body_bn), ''), trim(p_body_en)),
    trim(p_body_en),
    jsonb_build_object('announcement_id', v_announcement_id, 'audience', p_audience),
    'in_app'
  from public.profiles p
  where p.account_status = 'active'
    and p.is_blocked = false
    and (
      p_audience = 'all' or
      exists (
        select 1 from public.user_roles ur
        where ur.user_id = p.id
          and ur.role::text = p_audience
          and ur.status = 'verified'
      )
    );

  get diagnostics v_sent_count = row_count;

  update public.announcements
  set sent_count = v_sent_count
  where id = v_announcement_id;

  return jsonb_build_object(
    'success', true,
    'announcementId', v_announcement_id,
    'sentCount', v_sent_count
  );
end;
$$;

revoke all on function public.admin_broadcast_announcement(text, text, text, text, text) from public, anon;
grant execute on function public.admin_broadcast_announcement(text, text, text, text, text) to authenticated, service_role;
