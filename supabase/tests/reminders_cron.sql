-- ============================================================
-- HLT-2: pgTAP smoke tests for cron helper function
-- Run with: supabase test db
-- ============================================================

begin;

select plan(6);

-- 1. Function exists
select has_function(
  'public',
  'trigger_send_reminders',
  'trigger_send_reminders() function should exist'
);

-- 2. Function is security definer
select is(
  (select prosecdef from pg_proc p
     join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'trigger_send_reminders'),
  true,
  'trigger_send_reminders should be SECURITY DEFINER'
);

-- 3. pg_cron job is scheduled
select ok(
  exists(
    select 1 from cron.job where jobname = 'send-reminders'
  ),
  'cron job send-reminders should be scheduled'
);

-- 4. The address and key come from Vault (rolled back, so nothing is sent)
delete from vault.secrets where name in ('project_url', 'supabase_service_role_key');
select public.trigger_send_reminders();
select is(
  (select count(*)::int from net.http_request_queue where url like '%/functions/v1/send-reminders'),
  0,
  'nothing is called while the secrets are missing'
);

select vault.create_secret('https://example.test/', 'project_url');
select vault.create_secret('test-key', 'supabase_service_role_key');
select public.trigger_send_reminders();
select is(
  (select count(*)::int from net.http_request_queue
    where url = 'https://example.test/functions/v1/send-reminders'
      and headers ->> 'Authorization' = 'Bearer test-key'),
  1,
  'the function is called once with the Vault address and key'
);

-- 5. People cannot start the job
select ok(
  not has_function_privilege('anon', 'public.trigger_send_reminders()', 'execute')
    and not has_function_privilege('authenticated', 'public.trigger_send_reminders()', 'execute'),
  'visitors and signed-in users cannot run trigger_send_reminders'
);

select * from finish();

rollback;
