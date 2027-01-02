-- The line for AI voice calls. Google allows only a few calls at a time, so a person holds one of the
-- places while calling and everyone else waits in the order they came.
-- Only the website's server uses this. A row is gone soon after the call or the waiting ends.

create table if not exists public.ai_call_line (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  -- The place in the line, or the place in a call, is lost after this
  held_until timestamptz not null,
  is_calling boolean not null default false
);

alter table public.ai_call_line enable row level security;
revoke all on public.ai_call_line from public, anon, authenticated;

comment on table public.ai_call_line is
  'Who is in an AI voice call or waiting for one. Read and written only by the server.';

-- Joins the line, or keeps the place in it. Returns the person's number in
-- the line, 1 for the next one. 0 means that the person holds a call place for p_hold_seconds. Asking again does not make that
-- longer, or someone could keep a place without calling. Only a call that starts does (p_starts).
create or replace function public.take_ai_call_turn(
  p_user_id uuid,
  p_places integer,
  p_hold_seconds integer,
  p_starts boolean
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me public.ai_call_line%rowtype;
  v_calling integer;
  v_ahead integer;
begin
  if p_user_id is null or p_places < 1 or p_hold_seconds < 1 then
    raise exception 'Invalid call line request';
  end if;

  -- One at a time, or two people could take the last place together
  perform pg_advisory_xact_lock(hashtext('ai_call_line'));
  delete from public.ai_call_line where held_until <= clock_timestamp();

  -- Someone who stops asking for 30 seconds has left
  insert into public.ai_call_line as l (user_id, held_until)
  values (p_user_id, clock_timestamp() + interval '30 seconds')
  on conflict (user_id) do update
    set held_until = case when l.is_calling then l.held_until else excluded.held_until end
  returning * into v_me;

  if v_me.is_calling then
    if not p_starts then
      return 0;
    end if;
  else
    select count(*) into v_calling from public.ai_call_line where is_calling;
    select count(*) into v_ahead from public.ai_call_line
    where not is_calling and (joined_at, user_id) < (v_me.joined_at, v_me.user_id);
    if v_calling + v_ahead >= p_places then
      return v_calling + v_ahead - p_places + 1;
    end if;
  end if;

  update public.ai_call_line
  set is_calling = true,
      held_until = clock_timestamp() + make_interval(secs => p_hold_seconds)
  where user_id = p_user_id;
  return 0;
end;
$$;

-- Gives the place to the next person.
create or replace function public.leave_ai_call_line(p_user_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.ai_call_line where user_id = p_user_id;
$$;

revoke all on function public.take_ai_call_turn(uuid, integer, integer, boolean) from public, anon, authenticated;
revoke all on function public.leave_ai_call_line(uuid) from public, anon, authenticated;
grant execute on function public.take_ai_call_turn(uuid, integer, integer, boolean) to service_role;
grant execute on function public.leave_ai_call_line(uuid) to service_role;

-- Chats with the AI are stored from now on. They can hold personal matters, so only their owner reads them.
drop policy if exists "ai_conversations_admin_all" on public.ai_conversations;
drop policy if exists "ai_messages_admin_all" on public.ai_messages;
