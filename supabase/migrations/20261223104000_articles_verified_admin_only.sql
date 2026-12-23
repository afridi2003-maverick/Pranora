-- ============================================================
-- Articles: a pending admin request must not grant admin rights
--
-- The policy checked for an admin role row but not that it was verified, and
-- anyone could create a pending one for themselves.
-- ============================================================

drop policy if exists "Admins can manage articles" on public.articles;
create policy "Admins can manage articles"
  on public.articles for all
  using (public.is_admin())
  with check (public.is_admin());

-- Admin is granted by an existing admin, never requested through the app
drop policy if exists "user_roles: insert request or admin" on public.user_roles;
create policy "user_roles: insert request or admin"
  on public.user_roles for insert
  with check (
    (
      auth.uid() = user_id
      and verified_by is null
      and verified_at is null
      and (
        (role = 'owner' and status = 'verified')
        or (role not in ('owner', 'admin') and status = 'pending')
      )
    )
    or public.is_admin()
  );
