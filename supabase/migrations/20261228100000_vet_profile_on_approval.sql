-- An approved vet gets a doctor profile (public.vets), and keeps it in step with the role.
-- Before this only the seeds created one, so a new vet could not write records,
-- prescriptions or take online consultations.

-- 1. The role decision creates, updates or hides the profile
create or replace function public.sync_vet_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name   text;
  v_number text;
begin
  if tg_op = 'DELETE' then
    update public.vets set verification = 'draft' where user_id = old.user_id;
    return old;
  end if;

  if new.status is distinct from 'verified' then
    update public.vets set verification = new.status where user_id = new.user_id;
    return new;
  end if;

  v_number := nullif(btrim(new.licence_number), '');
  if v_number is not null and exists (
    select 1 from public.vets
    where upper(bvc_reg_no) = upper(v_number) and user_id is distinct from new.user_id
  ) then
    raise exception 'vet_number_taken';
  end if;

  select nullif(btrim(full_name), '') into v_name from public.profiles where id = new.user_id;

  insert into public.vets (user_id, full_name_en, full_name_bn, bvc_reg_no, verification)
  values (
    new.user_id,
    coalesce(v_name, 'Veterinarian'),
    case when v_name ~ '[ঀ-৿]' then v_name end,
    v_number,
    'verified'
  )
  on conflict (user_id) do update
  set verification = 'verified',
      bvc_reg_no = coalesce(excluded.bvc_reg_no, public.vets.bvc_reg_no);
  return new;
end;
$$;

revoke all on function public.sync_vet_profile() from public, anon, authenticated;

create trigger trg_sync_vet_profile
  after insert or update of status, licence_number on public.user_roles
  for each row when (new.role = 'vet')
  execute function public.sync_vet_profile();

create trigger trg_hide_vet_profile
  after delete on public.user_roles
  for each row when (old.role = 'vet')
  execute function public.sync_vet_profile();

-- 2. Vets approved before today. A number used twice is left empty for an admin to settle.
insert into public.vets (user_id, full_name_en, full_name_bn, bvc_reg_no, verification)
select r.user_id,
       coalesce(nullif(btrim(p.full_name), ''), 'Veterinarian'),
       case when p.full_name ~ '[ঀ-৿]' then btrim(p.full_name) end,
       case
         when count(*) over (partition by upper(btrim(r.licence_number))) = 1
          and not exists (select 1 from public.vets v where upper(v.bvc_reg_no) = upper(btrim(r.licence_number)))
         then nullif(btrim(r.licence_number), '')
       end,
       'verified'
from public.user_roles r
join public.profiles p on p.id = r.user_id
where r.role = 'vet' and r.status = 'verified'
on conflict (user_id) do nothing;

-- 3. A vet edits their own public details. The BVC number and approval stay with admins, and so
--    does the name: a vet can only add a missing Bangla one, because it is printed on prescriptions.
create or replace function public.save_my_vet_profile(
  p_full_name_bn text,
  p_degrees text,
  p_specialization text,
  p_experience_years smallint,
  p_consultation_fee numeric,
  p_online_consult boolean,
  p_photo_url text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_signed_in';
  end if;
  if p_consultation_fee < 0 or p_consultation_fee > 100000 then
    raise exception 'invalid_fee';
  end if;
  if p_experience_years < 0 or p_experience_years > 70 then
    raise exception 'invalid_experience';
  end if;
  if coalesce(p_online_consult, false) and coalesce(p_consultation_fee, 0) = 0 then
    raise exception 'fee_needed_for_online';
  end if;

  update public.vets
  set full_name_bn     = coalesce(full_name_bn, nullif(btrim(left(p_full_name_bn, 120)), '')),
      degrees          = nullif(btrim(left(p_degrees, 200)), ''),
      specialization   = nullif(btrim(left(p_specialization, 200)), ''),
      experience_years = p_experience_years,
      consultation_fee = p_consultation_fee,
      online_consult   = coalesce(p_online_consult, false),
      photo_url        = nullif(btrim(left(p_photo_url, 500)), '')
  where user_id = v_uid and verification = 'verified';
  if not found then
    raise exception 'not_a_verified_vet';
  end if;
end;
$$;

revoke all on function public.save_my_vet_profile(text, text, text, smallint, numeric, boolean, text) from public, anon;
grant execute on function public.save_my_vet_profile(text, text, text, smallint, numeric, boolean, text) to authenticated;
