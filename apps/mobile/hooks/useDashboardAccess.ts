import { useMemo } from 'react';
import { getDashboardAccess } from '@pranora/api';
import { useSession } from './useSession';

/** The dashboards this person can open, and whether that is known yet. Same rules as the web. */
export function useDashboardAccess() {
  const { roles, providerTypes, rolesStatus } = useSession();
  const access = useMemo(() => getDashboardAccess(roles, providerTypes), [roles, providerTypes]);
  return { status: rolesStatus, access };
}
