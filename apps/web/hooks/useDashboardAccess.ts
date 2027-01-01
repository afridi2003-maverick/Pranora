'use client';

import { useMemo } from 'react';
import { canUseAssistant, getDashboardAccess, type DashboardAccess } from '../lib/dashboardRoles';
import { useSession } from './useSession';

export type DashboardAccessStatus = 'loading' | 'signedOut' | 'error' | 'ready';

/** The dashboards the current user can open, and whether that is known yet. A doctor has no pet owner dashboard. */
export function useDashboardAccess(): { status: DashboardAccessStatus; access: DashboardAccess } {
  const { roles, providerTypes, rolesStatus, isLoading, isAuthenticated } = useSession();
  const access = useMemo(() => {
    const all = getDashboardAccess(roles, providerTypes);
    if (!all.allowed.includes('doctor')) return all;
    return { ...all, allowed: all.allowed.filter((key) => key !== 'consumer') };
  }, [roles, providerTypes]);
  const status = isLoading ? 'loading' : isAuthenticated ? rolesStatus : 'signedOut';
  return { status, access };
}

/** False for doctors and pet shop owners, so links to the AI can be left out. The server refuses them too. */
export function useCanUseAssistant(): boolean {
  return canUseAssistant(useDashboardAccess().access);
}
