-- Fix: Prevent role spoofing in set_call_recording_consent RPC.
-- A caller must be a participant of the call_session, and if owner_user_id / vet_user_id
-- are populated on the session, their participant_role is derived server-side.

create or replace function public.set_call_recording_consent(
  p_call_session_id uuid,
  p_consented boolean,
  p_role text default 'owner'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.call_sessions;
  v_effective_role text;
  v_owner_ok boolean := false;
  v_vet_ok boolean := false;
  v_new_status text := 'off';
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_session
  from public.call_sessions
  where id = p_call_session_id;

  if not found then
    raise exception 'Call session not found';
  end if;

  if v_session.initiated_by_user_id <> v_user_id
     and coalesce(v_session.owner_user_id, v_user_id) <> v_user_id
     and coalesce(v_session.vet_user_id, v_user_id) <> v_user_id then
    raise exception 'Not authorized for this call session';
  end if;

  if v_session.vet_user_id = v_user_id then
    v_effective_role := 'vet';
  elsif v_session.owner_user_id = v_user_id then
    v_effective_role := 'owner';
  elsif p_role in ('owner', 'vet') then
    v_effective_role := p_role;
  else
    raise exception 'Invalid participant role';
  end if;

  insert into public.call_recording_consents (
    call_session_id, user_id, participant_role, consented, consented_at
  )
  values (
    p_call_session_id,
    v_user_id,
    v_effective_role,
    p_consented,
    case when p_consented then now() else null end
  )
  on conflict (call_session_id, user_id)
  do update set
    participant_role = excluded.participant_role,
    consented = excluded.consented,
    consented_at = excluded.consented_at;

  select
    coalesce(bool_or(participant_role = 'owner' and consented), false),
    coalesce(bool_or(participant_role = 'vet' and consented), false)
  into v_owner_ok, v_vet_ok
  from public.call_recording_consents
  where call_session_id = p_call_session_id;

  if v_owner_ok and v_vet_ok then
    v_new_status := 'recording';
  elsif v_owner_ok or v_vet_ok then
    v_new_status := 'pending_consent';
  else
    v_new_status := 'off';
  end if;

  update public.call_sessions
  set
    recording_status = v_new_status,
    updated_at = now()
  where id = p_call_session_id;

  return v_new_status;
end;
$$;
