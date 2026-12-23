-- ============================================================================
-- Security fix: block self-request of the admin role (AUDIT FIND-20)
-- ----------------------------------------------------------------------------
-- The user_roles INSERT policy let a user self-insert any non-owner role with
-- status='pending' — including 'admin'. They could not self-approve, but could
-- spam the admin verification queue with pending admin requests. Exclude 'admin'
-- from the self-request branch; only an existing admin can grant admin.
-- Forward-only.
-- ============================================================================

drop policy if exists "user_roles: insert request or admin" on public.user_roles;

create policy "user_roles: insert request or admin"
  on public.user_roles
  for insert
  to public
  with check (
    (
      auth.uid() = user_id
      and role <> 'admin'::user_role
      and (
        (role = 'owner'::user_role and status = 'verified'::verification_status)
        or (role <> 'owner'::user_role and status = 'pending'::verification_status)
      )
    )
    or public.is_admin()
  );
