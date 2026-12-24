-- ============================================================================
-- Security fix: revoke client EXECUTE on internal functions (AUDIT FIND-14)
-- ----------------------------------------------------------------------------
-- Supabase default privileges grant EXECUTE on every public function to anon
-- and authenticated. That exposed trigger functions, cron jobs and internal
-- notification helpers to direct client calls — e.g. an anonymous caller could
-- run escalate_unreviewed_rescue_reports() or the urgent-report notifier.
--
-- These functions are only meant to run from triggers (which bypass EXECUTE
-- checks), from pg_cron (runs as the job owner), or from other SECURITY DEFINER
-- functions (run as the function owner). Revoking EXECUTE from anon/authenticated
-- blocks direct client invocation without affecting any of those paths.
--
-- NOTE: a broader tightening (revoking blanket table write grants and narrowing
-- the many `TO public` RLS policies to `TO authenticated`) is recommended but is
-- left to dedicated, per-table changes to avoid breaking legitimate flows; the
-- owner-scoped policies already gate writes on auth.uid(), so anon cannot write
-- to them directly today. Forward-only.
-- ============================================================================

revoke execute on function public.alert_nearby_users_for_lost_found(p_report_id uuid, p_radius_km numeric) from public, anon, authenticated;
revoke execute on function public.audit_row_change() from public, anon, authenticated;
revoke execute on function public.escalate_unreviewed_rescue_reports() from public, anon, authenticated;
revoke execute on function public.guard_order_customer_update() from public, anon, authenticated;
revoke execute on function public.guard_profile_email_verification() from public, anon, authenticated;
revoke execute on function public.guard_provider_email_verification() from public, anon, authenticated;
revoke execute on function public.guard_review_author_update() from public, anon, authenticated;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.notify_urgent_rescue_report(p_report_id uuid) from public, anon, authenticated;
revoke execute on function public.process_due_adoption_followups() from public, anon, authenticated;
revoke execute on function public.refresh_provider_rating() from public, anon, authenticated;
revoke execute on function public.set_adopter_prefs_updated_at() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.trg_urgent_rescue_report_alert() from public, anon, authenticated;
revoke execute on function public.trigger_send_reminders() from public, anon, authenticated;

-- Keep the service_role able to run cron/maintenance helpers explicitly.
grant execute on function public.escalate_unreviewed_rescue_reports() to service_role;
grant execute on function public.trigger_send_reminders() to service_role;
grant execute on function public.process_due_adoption_followups() to service_role;
grant execute on function public.alert_nearby_users_for_lost_found(uuid, numeric) to service_role;
grant execute on function public.notify_urgent_rescue_report(uuid) to service_role;
