-- Privacy: SMS should be opt-in, not opt-out (AUDIT FIND-34)
-- profiles.sms_opt_in defaulted to true, enrolling new users into SMS without
-- consent. Default to false; existing rows keep their explicit value.
-- Forward-only.
alter table public.profiles alter column sms_opt_in set default false;
