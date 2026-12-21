-- ============================================================
-- Email Verification Subsystem
-- Supports:
--   1. User account email verification (profiles.email_verified)
--   2. Clinic / provider / shelter email verification (providers.email_verified)
--   3. Hashed 6-digit OTP code + 256-bit link token challenges
--   4. Tamper-proof triggers resetting verification on email change
-- ============================================================

-- 1. Add verification tracking columns to profiles & providers
alter table public.profiles
  add column if not exists email_verified boolean not null default false,
  add column if not exists email_verified_at timestamptz;

alter table public.providers
  add column if not exists email_verified boolean not null default false,
  add column if not exists email_verified_at timestamptz;

-- 2. Triggers to prevent spoofing and reset verification when email changes
create or replace function public.guard_profile_email_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_verifying boolean := current_setting('pranora.verifying_email', true) = 'true';
  v_privileged boolean := auth.role() = 'service_role' or public.is_admin();
begin
  if new.email is distinct from old.email then
    if not v_verifying and not v_privileged then
      new.email_verified := false;
      new.email_verified_at := null;
    end if;
  elsif (new.email_verified is distinct from old.email_verified or new.email_verified_at is distinct from old.email_verified_at)
    and not v_verifying and not v_privileged then
    new.email_verified := old.email_verified;
    new.email_verified_at := old.email_verified_at;
  end if;

  if new.email is null then
    new.email_verified := false;
    new.email_verified_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_email_verification on public.profiles;
create trigger trg_guard_profile_email_verification
  before update on public.profiles
  for each row execute function public.guard_profile_email_verification();

create or replace function public.guard_provider_email_verification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_verifying boolean := current_setting('pranora.verifying_email', true) = 'true';
  v_privileged boolean := auth.role() = 'service_role' or public.is_admin();
begin
  if new.email is distinct from old.email then
    if not v_verifying and not v_privileged then
      new.email_verified := false;
      new.email_verified_at := null;
    end if;
  elsif (new.email_verified is distinct from old.email_verified or new.email_verified_at is distinct from old.email_verified_at)
    and not v_verifying and not v_privileged then
    new.email_verified := old.email_verified;
    new.email_verified_at := old.email_verified_at;
  end if;

  if new.email is null then
    new.email_verified := false;
    new.email_verified_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_provider_email_verification on public.providers;
create trigger trg_guard_provider_email_verification
  before update on public.providers
  for each row execute function public.guard_provider_email_verification();

-- 3. Verification challenges table
create table if not exists public.email_verifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  provider_id  uuid references public.providers(id) on delete cascade,
  email        text not null,
  purpose      text not null check (purpose in ('account_email', 'provider_email', 'shelter_email')),
  code_hash    text not null,
  token_hash   text not null unique,
  attempts     integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 5 check (max_attempts > 0),
  expires_at   timestamptz not null,
  verified_at  timestamptz,
  created_at   timestamptz not null default now(),
  constraint email_verifications_provider_required check (
    (purpose = 'account_email' and provider_id is null)
    or (purpose in ('provider_email', 'shelter_email') and provider_id is not null)
  )
);

create index if not exists idx_email_verifications_user_purpose
  on public.email_verifications (user_id, purpose, created_at desc);

create index if not exists idx_email_verifications_email_active
  on public.email_verifications (lower(email), verified_at, expires_at);

alter table public.email_verifications enable row level security;

drop policy if exists "email_verifications: owner or admin read" on public.email_verifications;
create policy "email_verifications: owner or admin read"
  on public.email_verifications for select
  using (auth.uid() = user_id or public.is_admin());

-- Never expose secret hashes directly to client roles
revoke all on public.email_verifications from anon, authenticated;
grant select (id, user_id, provider_id, email, purpose, attempts, max_attempts, expires_at, verified_at, created_at)
  on public.email_verifications to authenticated;

-- 4. Server-only RPC to create a challenge after Edge Function generates OTP + token
create or replace function public.create_email_verification_challenge(
  p_user_id     uuid,
  p_email       text,
  p_purpose     text default 'account_email',
  p_provider_id uuid default null,
  p_code        text default null,
  p_token       text default null,
  p_ttl_minutes integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email       text;
  v_now         timestamptz := now();
  v_expires_at  timestamptz;
  v_last_sent   timestamptz;
  v_hourly_cnt  integer;
  v_id          uuid := gen_random_uuid();
  v_code_hash   text;
  v_token_hash  text;
  v_provider    record;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Permission denied: server role required';
  end if;

  if p_user_id is null then
    raise exception 'User ID is required';
  end if;

  v_email := lower(trim(coalesce(p_email, '')));
  if v_email !~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$' then
    raise exception 'Valid email address is required';
  end if;

  if p_purpose not in ('account_email', 'provider_email', 'shelter_email') then
    raise exception 'Invalid verification purpose';
  end if;

  if p_code is null or length(trim(p_code)) <> 6 or trim(p_code) !~ '^[0-9]{6}$' then
    raise exception '6-digit verification code is required';
  end if;

  if p_token is null or length(trim(p_token)) < 32 then
    raise exception 'Secure link token is required';
  end if;

  if p_purpose = 'account_email' then
    if exists (
      select 1 from public.profiles
      where lower(email) = v_email and id <> p_user_id
    ) then
      raise exception 'This email is already associated with another account';
    end if;
  else
    if p_provider_id is null then
      raise exception 'Provider ID is required for business email verification';
    end if;

    select id, owner_user_id into v_provider
    from public.providers
    where id = p_provider_id;

    if v_provider.id is null then
      raise exception 'Provider not found';
    end if;

    if v_provider.owner_user_id <> p_user_id and not public.is_admin() then
      raise exception 'Not authorized to verify email for this provider';
    end if;
  end if;

  -- Cooldown: 60 seconds between requests per user + purpose
  select max(created_at) into v_last_sent
  from public.email_verifications
  where user_id = p_user_id
    and purpose = p_purpose;

  if v_last_sent is not null and v_last_sent > v_now - interval '60 seconds' then
    raise exception 'Please wait before requesting another verification email (%s seconds remaining)',
      greatest(1, ceil(extract(epoch from (v_last_sent + interval '60 seconds' - v_now)))::integer);
  end if;

  -- Rate limit: max 5 requests per hour per user
  select count(*) into v_hourly_cnt
  from public.email_verifications
  where user_id = p_user_id
    and created_at > v_now - interval '1 hour';

  if v_hourly_cnt >= 5 then
    raise exception 'Too many verification email requests. Please try again later.';
  end if;

  -- Expire prior unverified challenges for this user + purpose
  update public.email_verifications
  set expires_at = least(expires_at, v_now)
  where user_id = p_user_id
    and purpose = p_purpose
    and verified_at is null
    and expires_at > v_now;

  v_expires_at := v_now + make_interval(mins => greatest(1, least(coalesce(p_ttl_minutes, 10), 60)));
  v_code_hash := encode(sha256(convert_to(v_id::text || ':' || v_email || ':' || trim(p_code), 'UTF8')), 'hex');
  v_token_hash := encode(sha256(convert_to('token:' || trim(p_token), 'UTF8')), 'hex');

  insert into public.email_verifications (
    id, user_id, provider_id, email, purpose, code_hash, token_hash, expires_at
  ) values (
    v_id, p_user_id, p_provider_id, v_email, p_purpose, v_code_hash, v_token_hash, v_expires_at
  );

  return jsonb_build_object(
    'verification_id', v_id,
    'email', v_email,
    'purpose', p_purpose,
    'expires_at', v_expires_at
  );
end;
$$;

revoke all on function public.create_email_verification_challenge(uuid, text, text, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.create_email_verification_challenge(uuid, text, text, uuid, text, text, integer) to service_role;

-- 5. Confirm email verification using 6-digit code (authenticated) OR 256-bit URL token
create or replace function public.confirm_email_verification(
  p_email   text default null,
  p_code    text default null,
  p_token   text default null,
  p_purpose text default 'account_email'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now         timestamptz := now();
  v_caller      uuid := auth.uid();
  v_is_service  boolean := auth.role() = 'service_role';
  v_row         public.email_verifications%rowtype;
  v_token_hash  text;
  v_code_hash   text;
  v_email       text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if p_token is not null and length(trim(p_token)) > 0 then
    v_token_hash := encode(sha256(convert_to('token:' || trim(p_token), 'UTF8')), 'hex');

    select * into v_row
    from public.email_verifications
    where token_hash = v_token_hash
    for update;

    if v_row.id is null then
      raise exception 'Invalid or unknown verification link';
    end if;

    if v_row.verified_at is not null then
      raise exception 'This email has already been verified';
    end if;

    if v_row.expires_at <= v_now then
      raise exception 'Verification link has expired. Please request a new one.';
    end if;
  else
    if not v_is_service and v_caller is null then
      raise exception 'Authentication required to verify with a 6-digit code';
    end if;

    if v_email is null or p_code is null or trim(p_code) !~ '^[0-9]{6}$' then
      raise exception 'Valid email and 6-digit code are required';
    end if;

    select * into v_row
    from public.email_verifications
    where user_id = v_caller
      and lower(email) = v_email
      and purpose = coalesce(nullif(p_purpose, ''), 'account_email')
      and verified_at is null
    order by created_at desc
    limit 1
    for update;

    if v_row.id is null then
      raise exception 'No pending verification code found for this email';
    end if;

    if v_row.expires_at <= v_now then
      raise exception 'Verification code has expired. Please request a new one.';
    end if;

    if v_row.attempts >= v_row.max_attempts then
      raise exception 'Maximum verification attempts exceeded. Please request a new code.';
    end if;

    v_code_hash := encode(
      sha256(convert_to(v_row.id::text || ':' || lower(v_row.email) || ':' || trim(p_code), 'UTF8')),
      'hex'
    );

    if v_row.code_hash <> v_code_hash then
      update public.email_verifications
      set attempts = attempts + 1
      where id = v_row.id;

      raise exception 'Invalid verification code (%s attempts remaining)',
        greatest(0, v_row.max_attempts - (v_row.attempts + 1));
    end if;
  end if;

  -- Mark challenge verified and update target record safely
  update public.email_verifications
  set verified_at = v_now
  where id = v_row.id;

  perform set_config('pranora.verifying_email', 'true', true);

  if v_row.purpose = 'account_email' then
    update public.profiles
    set email = v_row.email,
        email_verified = true,
        email_verified_at = v_now,
        updated_at = v_now
    where id = v_row.user_id;
  else
    update public.providers
    set email = v_row.email,
        email_verified = true,
        email_verified_at = v_now,
        updated_at = v_now
    where id = v_row.provider_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'verification_id', v_row.id,
    'email', v_row.email,
    'purpose', v_row.purpose,
    'provider_id', v_row.provider_id,
    'verified_at', v_now
  );
end;
$$;

revoke all on function public.confirm_email_verification(text, text, text, text) from public;
grant execute on function public.confirm_email_verification(text, text, text, text) to anon, authenticated, service_role;

-- 6. Read caller's current email verification summary + cooldown status
create or replace function public.get_email_verification_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller   uuid := auth.uid();
  v_profile  record;
  v_pending  record;
begin
  if v_caller is null then
    raise exception 'Authentication required';
  end if;

  select email, email_verified, email_verified_at
  into v_profile
  from public.profiles
  where id = v_caller;

  select id, email, purpose, expires_at, created_at,
         greatest(0, max_attempts - attempts) as attempts_remaining
  into v_pending
  from public.email_verifications
  where user_id = v_caller
    and purpose = 'account_email'
    and verified_at is null
    and expires_at > now()
  order by created_at desc
  limit 1;

  return jsonb_build_object(
    'email', v_profile.email,
    'email_verified', coalesce(v_profile.email_verified, false),
    'email_verified_at', v_profile.email_verified_at,
    'pending', case
      when v_pending.id is null then null
      else jsonb_build_object(
        'id', v_pending.id,
        'email', v_pending.email,
        'purpose', v_pending.purpose,
        'expires_at', v_pending.expires_at,
        'created_at', v_pending.created_at,
        'attempts_remaining', v_pending.attempts_remaining
      )
    end
  );
end;
$$;

revoke all on function public.get_email_verification_status() from public, anon;
grant execute on function public.get_email_verification_status() to authenticated, service_role;
