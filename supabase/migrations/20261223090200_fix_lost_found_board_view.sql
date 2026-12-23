-- ============================================================================
-- Security fix: writable SECURITY DEFINER view lost_found_board (AUDIT FIND-03)
-- ----------------------------------------------------------------------------
-- The view was a plain (non security_invoker) view owned by postgres, and
-- Supabase default privileges grant anon/authenticated full rights on new
-- views. A DELETE/UPDATE through the view therefore ran as the view owner and
-- bypassed animal_reports RLS: an anonymous caller could delete any rescue /
-- lost-found report through it.
--
-- Fix: recreate the view WITH (security_invoker = true) so access runs with the
-- caller's privileges (and hits animal_reports RLS), and grant only SELECT.
-- Forward-only.
-- ============================================================================

drop view if exists public.lost_found_board cascade;

create view public.lost_found_board
with (security_invoker = true) as
select
  id,
  kind,
  species,
  description,
  photos,
  area_text,
  district_id,
  upazila_id,
  last_seen_at,
  created_at,
  st_snaptogrid(location::geometry, 0.01)::geography as approx_location,
  st_y(st_snaptogrid(location::geometry, 0.01)) as approx_lat,
  st_x(st_snaptogrid(location::geometry, 0.01)) as approx_lng
from public.animal_reports
where kind in ('lost', 'found')
  and status not in ('closed', 'rejected', 'duplicate');

-- Read-only exposure: no INSERT/UPDATE/DELETE through the view.
revoke all on public.lost_found_board from anon, authenticated;
grant select on public.lost_found_board to anon, authenticated;
