-- Hardening: pin search_path on SECURITY DEFINER functions (AUDIT FIND-34)
-- These definer functions lacked SET search_path, a search_path-injection gap.
-- (create_online_consultation, initiate_call, schedule_booking_reminders were
-- already pinned in their own fix migrations.) Forward-only.
alter function public.cancel_booking_reminders(uuid) set search_path = public;
alter function public.end_call(uuid, integer) set search_path = public;
alter function public.request_pet_taxi(uuid, text, text, text, boolean, boolean, timestamp with time zone, integer, text) set search_path = public;
