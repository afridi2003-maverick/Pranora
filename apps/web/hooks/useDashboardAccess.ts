'use client';

import { useMemo } from 'react';
import { getDashboardAccess, type DashboardAccess } from '../lib/dashboardRoles';
import { useSession } from './useSession';

export type DashboardAccessStatus = 'loading' | 'signedOut' | 'error' | 'ready';

/** The dashboards the current user can open, and whether that is known yet. */
export function useDashboardAccess(): { status: DashboardAccessStatus; access: DashboardAccess } {
  const { roles, providerTypes, rolesStatus, isLoading, isAuthenticated } = useSession();
  const access = useMemo(() => getDashboardAccess(roles, providerTypes), [roles, providerTypes]);
  const status = isLoading ? 'loading' : isAuthenticated ? rolesStatus : 'signedOut';
  return { status, access };
}
