-- Security: reduce account enumeration (AUDIT FIND-11)
-- check_signup_duplicates returned per-field existence and was executable by
-- anon, letting anyone probe which phones/emails are registered. It is only
-- called server-side by the signup route, so restrict it to service_role.
-- The signup route is also changed to return a single generic duplicate message.
-- Forward-only.
revoke execute on function public.check_signup_duplicates(text, text) from public, anon, authenticated;
grant execute on function public.check_signup_duplicates(text, text) to service_role;
