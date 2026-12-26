-- ============================================================
-- Reminders: read the project address from Vault
-- ------------------------------------------------------------
-- trigger_send_reminders() took the project ref from the database setting
-- app.supabase_project_ref, which cannot be set on hosted Supabase, so the
-- send-reminders job ran every 15 minutes without calling the function.
-- It now reads the Vault secret project_url, the one trigger_send_push() uses.
--
-- Vault secrets needed (add them in the dashboard, never in a migration):
--   project_url                 https://<project-ref>.supabase.co
--   supabase_service_role_key   the service_role key
-- Without them the job still does nothing. The old settings keep working.
-- ============================================================

create or replace function public.trigger_send_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_service_key text;
  v_project_ref text;
begin
  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'project_url' limit 1;
  select decrypted_secret into v_service_key
    from vault.decrypted_secrets where name = 'supabase_service_role_key' limit 1;

  if v_url is null then
    v_project_ref := nullif(current_setting('app.supabase_project_ref', true), '');
    v_url := 'https://' || v_project_ref || '.supabase.co';
  end if;
  v_service_key := coalesce(v_service_key, nullif(current_setting('app.service_role_key', true), ''));

  if v_url is null or v_service_key is null then
    raise notice 'trigger_send_reminders: project_url or service key not configured; skipping.';
    return;
  end if;

  perform net.http_post(
    url => rtrim(v_url, '/') || '/functions/v1/send-reminders',
    body => '{}'::jsonb,
    headers => jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_service_key
    )
  );
end;
$$;

revoke all on function public.trigger_send_reminders() from public, anon, authenticated;
