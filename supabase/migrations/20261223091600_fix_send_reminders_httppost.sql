-- Bug fix: trigger_send_reminders called a non-existent http_post signature (FIND-25)
-- The reminders cron used extensions.http_post(url=>,headers=>,body=>), which does
-- not exist; the pg_net function is net.http_post(url, body, params, headers, ...).
-- NOTE: requires the pg_net extension (present on Supabase, absent in the local
-- audit image), so this is corrected by signature but not runtime-verified here.
-- Forward-only.

CREATE OR REPLACE FUNCTION public.trigger_send_reminders()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_service_key text;
  v_project_ref text;
  v_url         text;
begin
  -- Read project ref from app.settings (set in supabase config.toml)
  v_project_ref := current_setting('app.supabase_project_ref', true);

  -- Try vault first; fall back gracefully so CI stays green
  begin
    select decrypted_secret
      into v_service_key
      from vault.decrypted_secrets
     where name = 'supabase_service_role_key'
     limit 1;
  exception when others then
    v_service_key := null;
  end;

  if v_service_key is null then
    v_service_key := current_setting('app.service_role_key', true);
  end if;

  if v_project_ref is null or v_service_key is null then
    raise notice 'trigger_send_reminders: project_ref or service_key not configured; skipping.';
    return;
  end if;

  v_url := 'https://' || v_project_ref || '.supabase.co/functions/v1/send-reminders';

  -- FIND-25: use the pg_net function with its real signature (net.http_post).
  perform net.http_post(
    url     => v_url,
    body    => '{}'::jsonb,
    headers => jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer ' || v_service_key
               )
  );
end;
$function$;
