-- pgTAP test suite for CALL-2: Owner-vet video call
begin;

select plan(13);

select has_table('public', 'call_sessions', 'call_sessions table exists');
select has_column('public', 'call_sessions', 'call_type', 'call_sessions.call_type exists');
select has_function('public', 'initiate_call', array['uuid', 'text'], 'initiate_call RPC exists');
select has_function('public', 'end_call', array['uuid', 'integer'], 'end_call RPC exists');
select has_column('public', 'call_sessions', 'consultation_id', 'a call can belong to a consultation');
select has_function('public', 'get_call_info', array['uuid', 'uuid'], 'get_call_info RPC exists');
select has_function('public', 'join_call', array['uuid', 'uuid'], 'join_call RPC exists');
select has_function('public', 'leave_call', array['uuid', 'boolean'], 'leave_call RPC exists');

-- Calls change only through the RPCs, which check who is asking and when
select is_empty($$
  select policyname from pg_policies
  where schemaname = 'public' and tablename = 'call_sessions' and cmd = 'UPDATE'
$$, 'nobody can edit a call directly');
select function_privs_are('public', 'join_call', array['uuid', 'uuid'], 'anon', '{}'::text[], 'signed-out visitors cannot join');
select function_privs_are('public', 'leave_call', array['uuid', 'boolean'], 'anon', '{}'::text[], 'signed-out visitors cannot end a call');
select function_privs_are('public', 'close_stale_calls', '{}'::text[], 'authenticated', '{}'::text[], 'only the server closes old rooms');
select function_privs_are('public', 'init_consult_online_payment', array['uuid', 'payment_method'], 'anon', '{}'::text[], 'signed-out visitors cannot start a payment');

select * from finish();

rollback;
