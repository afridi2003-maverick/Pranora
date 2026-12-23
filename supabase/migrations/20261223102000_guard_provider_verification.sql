-- ============================================================
-- Only admins can verify a provider
--
-- Owners could set verification, government status and ratings on their own row.
-- This trigger is deliberately not SECURITY DEFINER: current_user is then the
-- real database role, so trusted functions and the service role still work.
-- ============================================================

create or replace function public.guard_provider_trust_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.verification not in ('draft', 'pending')
       or new.verified_at is not null
       or new.is_government
       or new.rating_avg <> 0
       or new.rating_count <> 0 then
      raise exception 'Only administrators can set verification, government status or ratings';
    end if;
    return new;
  end if;

  if new.verified_at is distinct from old.verified_at
     or new.is_government is distinct from old.is_government
     or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count
     or new.owner_user_id is distinct from old.owner_user_id
     or (new.verification is distinct from old.verification
         -- An owner may submit a draft or a rejected application for review
         and not (new.verification = 'pending' and old.verification in ('draft', 'rejected'))) then
    raise exception 'Only administrators can change verification, government status, ratings or ownership';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_provider_trust_fields on public.providers;
create trigger trg_guard_provider_trust_fields
  before insert or update on public.providers
  for each row execute function public.guard_provider_trust_fields();

-- Sitters and trainers have the same self-verification problem
create or replace function public.guard_service_profile_trust_fields()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if new.is_verified is distinct from old.is_verified
     or new.rating is distinct from old.rating
     or new.review_count is distinct from old.review_count
     or new.user_id is distinct from old.user_id then
    raise exception 'Only administrators can change verification, ratings or ownership';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_sitter_trust_fields on public.sitters;
create trigger trg_guard_sitter_trust_fields
  before update on public.sitters
  for each row execute function public.guard_service_profile_trust_fields();

drop trigger if exists trg_guard_trainer_trust_fields on public.trainers;
create trigger trg_guard_trainer_trust_fields
  before update on public.trainers
  for each row execute function public.guard_service_profile_trust_fields();

-- Uploaded documents always start as pending review
create or replace function public.guard_provider_document_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    new.status := 'pending';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_provider_document_status on public.provider_documents;
create trigger trg_guard_provider_document_status
  before insert on public.provider_documents
  for each row execute function public.guard_provider_document_status();
