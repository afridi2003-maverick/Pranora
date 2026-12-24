-- Bug/hardening: cap free-text booking note length (AUDIT FIND-21)
-- create_booking accepted a multi-megabyte p_problem_note (zod caps the UI at
-- 1000 chars, but a direct RPC call bypassed that). Add a DB length cap so the
-- limit holds regardless of entry path. NOT VALID so historical rows are not
-- rechecked; it is enforced on every new insert/update. Forward-only.
alter table public.bookings
  add constraint bookings_problem_note_len
  check (problem_note is null or char_length(problem_note) <= 2000) not valid;
