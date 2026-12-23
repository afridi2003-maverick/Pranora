-- ============================================================================
-- Security fix: exact rescuer location exposed to any user (AUDIT FIND-13)
-- ----------------------------------------------------------------------------
-- The rescuer_profiles SELECT policy returned full rows (including the exact
-- base_location point) to any authenticated user whenever is_available = true,
-- exposing volunteers' home/base coordinates. Discovery already has a vetted
-- RPC (nearby_rescuers) that returns only coarse distance, so restrict the
-- table itself to the owner and admins. Forward-only.
-- ============================================================================

drop policy if exists "rescuer_profiles: select access" on public.rescuer_profiles;

create policy "rescuer_profiles: select own or admin"
  on public.rescuer_profiles for select
  using (auth.uid() = user_id or is_admin());
