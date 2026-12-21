-- Forward-fix migration for BUG-06
-- Prevent IDOR in upsert_adopter_preferences and get_adoption_matches by checking auth.uid().

create or replace function public.upsert_adopter_preferences(
  p_user_id           uuid,
  p_species           text default 'any',
  p_preferred_gender  text default 'any',
  p_age_group         text default 'any',
  p_district_id       integer default null,
  p_wants_vaccinated  boolean default false,
  p_wants_neutered    boolean default false,
  p_has_other_pets    boolean default false,
  p_home_type         text default 'own_flat'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or (p_user_id is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'Unauthorized: cannot modify another user''s adopter preferences';
  end if;

  insert into public.adopter_preferences (
    user_id, species, preferred_gender, age_group,
    district_id, wants_vaccinated, wants_neutered,
    has_other_pets, home_type
  ) values (
    p_user_id, p_species, p_preferred_gender, p_age_group,
    p_district_id, p_wants_vaccinated, p_wants_neutered,
    p_has_other_pets, p_home_type
  )
  on conflict (user_id) do update set
    species           = excluded.species,
    preferred_gender  = excluded.preferred_gender,
    age_group         = excluded.age_group,
    district_id       = excluded.district_id,
    wants_vaccinated  = excluded.wants_vaccinated,
    wants_neutered    = excluded.wants_neutered,
    has_other_pets    = excluded.has_other_pets,
    home_type         = excluded.home_type,
    updated_at        = now();
end;
$$;

create or replace function public.get_adoption_matches(
  p_user_id  uuid,
  p_limit    integer default 10
)
returns table (
  listing_id    uuid,
  score         integer,
  species       text,
  gender        text,
  age_months    integer,
  title_bn      text,
  title_en      text,
  description_bn text,
  description_en text,
  photos        text[],
  is_vaccinated boolean,
  is_neutered   boolean,
  district_id   integer,
  status        text,
  created_at    timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefs public.adopter_preferences%rowtype;
begin
  if auth.uid() is null or (p_user_id is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'Unauthorized: cannot read another user''s adoption matches';
  end if;

  select * into v_prefs from public.adopter_preferences where user_id = p_user_id;

  if not found then
    return query
      select
        al.id,
        50 as score,
        al.species::text,
        al.gender::text,
        al.age_months,
        al.title_bn,
        al.title_en,
        al.description_bn,
        al.description_en,
        al.photos,
        al.is_vaccinated,
        al.is_neutered,
        al.district_id,
        al.status::text,
        al.created_at
      from public.adoption_listings al
      where al.status = 'available'
      order by al.created_at desc
      limit p_limit;
    return;
  end if;

  return query
    with scored as (
      select
        al.id,
        (
          case when v_prefs.species = 'any' or al.species::text = v_prefs.species then 35 else 0 end
          + case when v_prefs.preferred_gender = 'any' or al.gender::text = v_prefs.preferred_gender then 15 else 0 end
          + case
              when v_prefs.age_group = 'any' then 15
              when v_prefs.age_group = 'baby'   and al.age_months is not null and al.age_months < 6   then 15
              when v_prefs.age_group = 'young'  and al.age_months is not null and al.age_months between 6 and 23  then 15
              when v_prefs.age_group = 'adult'  and al.age_months is not null and al.age_months between 24 and 95 then 15
              when v_prefs.age_group = 'senior' and al.age_months is not null and al.age_months >= 96  then 15
              else 0
            end
          + case when v_prefs.district_id is null or al.district_id = v_prefs.district_id then 15 else 0 end
          + case when not v_prefs.wants_vaccinated or al.is_vaccinated then 10 else 0 end
          + case when not v_prefs.wants_neutered or al.is_neutered then 10 else 0 end
        ) as match_score,
        al.species,
        al.gender,
        al.age_months,
        al.title_bn,
        al.title_en,
        al.description_bn,
        al.description_en,
        al.photos,
        al.is_vaccinated,
        al.is_neutered,
        al.district_id,
        al.status,
        al.created_at
      from public.adoption_listings al
      where al.status = 'available'
    )
    select
      s.id,
      s.match_score,
      s.species::text,
      s.gender::text,
      s.age_months,
      s.title_bn,
      s.title_en,
      s.description_bn,
      s.description_en,
      s.photos,
      s.is_vaccinated,
      s.is_neutered,
      s.district_id,
      s.status::text,
      s.created_at
    from scored s
    order by s.match_score desc, s.created_at desc
    limit p_limit;

  insert into public.adoption_match_logs (user_id, listing_id, score)
    select p_user_id, s2.id, s2.match_score
    from (
      select
        al2.id,
        (
          case when v_prefs.species = 'any' or al2.species::text = v_prefs.species then 35 else 0 end
          + case when v_prefs.preferred_gender = 'any' or al2.gender::text = v_prefs.preferred_gender then 15 else 0 end
          + case
              when v_prefs.age_group = 'any' then 15
              when v_prefs.age_group = 'baby'   and al2.age_months is not null and al2.age_months < 6   then 15
              when v_prefs.age_group = 'young'  and al2.age_months is not null and al2.age_months between 6 and 23  then 15
              when v_prefs.age_group = 'adult'  and al2.age_months is not null and al2.age_months between 24 and 95 then 15
              when v_prefs.age_group = 'senior' and al2.age_months is not null and al2.age_months >= 96  then 15
              else 0
            end
          + case when v_prefs.district_id is null or al2.district_id = v_prefs.district_id then 15 else 0 end
          + case when not v_prefs.wants_vaccinated or al2.is_vaccinated then 10 else 0 end
          + case when not v_prefs.wants_neutered or al2.is_neutered then 10 else 0 end
        ) as match_score
      from public.adoption_listings al2
      where al2.status = 'available'
      order by match_score desc
      limit p_limit
    ) s2
  on conflict (user_id, listing_id) do update set
    score       = excluded.score,
    surfaced_at = now();
end;
$$;
