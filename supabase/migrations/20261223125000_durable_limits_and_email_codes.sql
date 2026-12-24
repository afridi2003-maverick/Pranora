-- 1. Request limits that hold across server instances. Keys arrive already hashed,
--    so no phone number, email or IP address is stored here.
create table if not exists public.request_limits (
  key text primary key,
  hits integer not null default 1,
  resets_at timestamptz not null
);

alter table public.request_limits enable row level security;
revoke all on public.request_limits from public, anon, authenticated;
create index if not exists request_limits_resets_at_idx on public.request_limits (resets_at);

create or replace function public.take_request_slot(p_key text, p_limit integer, p_window_seconds integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.request_limits%rowtype;
begin
  delete from public.request_limits where resets_at < now() - interval '1 day';

  insert into public.request_limits as r (key, hits, resets_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set hits = case when r.resets_at <= now() then 1 else r.hits + 1 end,
        resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
  returning * into v_row;

  -- 0 means allowed, otherwise the number of seconds to wait
  if v_row.hits <= p_limit then
    return 0;
  end if;
  return greatest(1, ceil(extract(epoch from (v_row.resets_at - now())))::integer);
end;
$$;

revoke execute on function public.take_request_slot(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_request_slot(text, integer, integer) to service_role;

-- 2. A wrong email code raised an error, which also undid the attempt counter, so a code
--    could be guessed without limit. A wrong code now returns a result and the count stays.
create or replace function public.confirm_email_verification(
  p_email text default null,
  p_code text default null,
  p_token text default null,
  p_purpose text default 'account_email'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_caller uuid := auth.uid();
  v_row public.email_verifications%rowtype;
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
begin
  if nullif(trim(coalesce(p_token, '')), '') is not null then
    select * into v_row
    from public.email_verifications
    where token_hash = encode(sha256(convert_to('token:' || trim(p_token), 'UTF8')), 'hex')
    for update;

    if v_row.id is null then
      return jsonb_build_object('success', false, 'code', 'link_invalid');
    end if;
    if v_row.verified_at is not null then
      return jsonb_build_object('success', false, 'code', 'already_verified');
    end if;
    if v_row.expires_at <= v_now then
      return jsonb_build_object('success', false, 'code', 'expired');
    end if;
  else
    if v_caller is null then
      raise exception 'Authentication required to verify with a 6-digit code';
    end if;
    if v_email is null or p_code is null or trim(p_code) !~ '^[0-9]{6}$' then
      return jsonb_build_object('success', false, 'code', 'code_invalid');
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

    if v_row.id is null or v_row.expires_at <= v_now then
      return jsonb_build_object('success', false, 'code', 'expired');
    end if;
    if v_row.attempts >= v_row.max_attempts then
      return jsonb_build_object('success', false, 'code', 'too_many_attempts');
    end if;

    if v_row.code_hash <> encode(
      sha256(convert_to(v_row.id::text || ':' || lower(v_row.email) || ':' || trim(p_code), 'UTF8')), 'hex'
    ) then
      update public.email_verifications set attempts = attempts + 1 where id = v_row.id;
      return jsonb_build_object(
        'success', false,
        'code', case when v_row.attempts + 1 >= v_row.max_attempts then 'too_many_attempts' else 'code_wrong' end
      );
    end if;
  end if;

  -- The address may have been taken by another account since the code was sent
  if v_row.purpose = 'account_email' and exists (
    select 1 from public.profiles where lower(email) = lower(v_row.email) and id <> v_row.user_id
  ) then
    return jsonb_build_object('success', false, 'code', 'email_unavailable');
  end if;

  update public.email_verifications set verified_at = v_now where id = v_row.id;
  perform set_config('pranora.verifying_email', 'true', true);

  if v_row.purpose = 'account_email' then
    update public.profiles
    set email = v_row.email, email_verified = true, email_verified_at = v_now, updated_at = v_now
    where id = v_row.user_id;
  else
    update public.providers
    set email = v_row.email, email_verified = true, email_verified_at = v_now, updated_at = v_now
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

-- 3. Anyone could ask whether a phone number or email has an account. Only the server needs this.
revoke execute on function public.check_signup_duplicates(text, text) from public, anon, authenticated;
grant execute on function public.check_signup_duplicates(text, text) to service_role;
