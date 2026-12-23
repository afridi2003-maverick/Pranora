-- ============================================================================
-- Security fix: OTP attempt counter never persisted -> brute force (FIND-17)
-- ----------------------------------------------------------------------------
-- On a wrong 6-digit code, confirm_email_verification incremented attempts and
-- then RAISEd — but the RAISE rolled back the UPDATE in the same transaction, so
-- the counter never advanced and the max-attempts lockout never triggered,
-- making the 6-digit code brute-forceable.
--
-- Fix: on a wrong code (and when already locked out) RETURN a failure object
-- instead of RAISEing, so the committed transaction persists the attempt count.
-- Forward-only.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.confirm_email_verification(p_email text DEFAULT NULL::text, p_code text DEFAULT NULL::text, p_token text DEFAULT NULL::text, p_purpose text DEFAULT 'account_email'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      return jsonb_build_object(
        'success', false,
        'error', 'Maximum verification attempts exceeded. Please request a new code.',
        'attempts_remaining', 0
      );
    end if;

    v_code_hash := encode(
      sha256(convert_to(v_row.id::text || ':' || lower(v_row.email) || ':' || trim(p_code), 'UTF8')),
      'hex'
    );

    if v_row.code_hash <> v_code_hash then
      -- FIND-17: persist the attempt. RAISE would roll back this UPDATE in the
      -- same transaction, so the lockout never triggered (OTP brute force).
      update public.email_verifications
      set attempts = attempts + 1
      where id = v_row.id;

      return jsonb_build_object(
        'success', false,
        'error', format('Invalid verification code (%s attempts remaining)',
                        greatest(0, v_row.max_attempts - (v_row.attempts + 1))),
        'attempts_remaining', greatest(0, v_row.max_attempts - (v_row.attempts + 1))
      );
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
$function$;
