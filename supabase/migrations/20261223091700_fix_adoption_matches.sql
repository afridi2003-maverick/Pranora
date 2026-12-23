-- ============================================================================
-- Bug fix: get_adoption_matches always errored (AUDIT FIND-22)
-- ----------------------------------------------------------------------------
-- Two runtime errors: (1) adoption_listings.age_months and district_id are
-- smallint but the function's RETURNS TABLE declares integer ("returned type
-- smallint does not match expected type integer"); (2) "listing_id" was
-- ambiguous in ON CONFLICT between the OUT-parameter variable and the table
-- column. Cast the two columns to integer and add #variable_conflict use_column.
-- Forward-only.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_adoption_matches(p_user_id uuid, p_limit integer DEFAULT 10)
 RETURNS TABLE(listing_id uuid, score integer, species text, gender text, age_months integer, title_bn text, title_en text, description_bn text, description_en text, photos text[], is_vaccinated boolean, is_neutered boolean, district_id integer, status text, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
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
        al.age_months::integer,
        al.title_bn,
        al.title_en,
        al.description_bn,
        al.description_en,
        al.photos,
        al.is_vaccinated,
        al.is_neutered,
        al.district_id::integer,
        al.status::text,
        al.created_at
      from public.adoption_listings al
      where al.status = 'available'
      order by al.created_at desc
      limit p_limit;
    return;
  end if;

  -- Compute scores once in a transaction-local temp table, log them, then return
  create temp table if not exists _tmp_adoption_matches (
    listing_id     uuid,
    score          integer,
    species        text,
    gender         text,
    age_months     integer,
    title_bn       text,
    title_en       text,
    description_bn text,
    description_en text,
    photos         text[],
    is_vaccinated  boolean,
    is_neutered    boolean,
    district_id    integer,
    status         text,
    created_at     timestamptz
  ) on commit drop;

  truncate table _tmp_adoption_matches;

  insert into _tmp_adoption_matches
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
      al.species::text,
      al.gender::text,
      al.age_months::integer,
      al.title_bn,
      al.title_en,
      al.description_bn,
      al.description_en,
      al.photos,
      al.is_vaccinated,
      al.is_neutered,
      al.district_id::integer,
      al.status::text,
      al.created_at
    from public.adoption_listings al
    where al.status = 'available'
    order by match_score desc, al.created_at desc
    limit p_limit;

  insert into public.adoption_match_logs (user_id, listing_id, score)
    select p_user_id, t.listing_id, t.score
    from _tmp_adoption_matches t
  on conflict (user_id, listing_id) do update set
    score       = excluded.score,
    surfaced_at = now();

  return query
    select
      t.listing_id,
      t.score,
      t.species,
      t.gender,
      t.age_months,
      t.title_bn,
      t.title_en,
      t.description_bn,
      t.description_en,
      t.photos,
      t.is_vaccinated,
      t.is_neutered,
      t.district_id,
      t.status,
      t.created_at
    from _tmp_adoption_matches t
    order by t.score desc, t.created_at desc;
end;
$function$;
