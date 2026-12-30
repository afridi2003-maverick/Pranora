import { useMemo } from 'react';
import { canUseAssistant, getDashboardAccess } from '@pranora/api';
import { useSession } from './useSession';

/** The dashboards this person can open, and whether that is known yet. Same rules as the web. */
export function useDashboardAccess() {
  const { roles, providerTypes, rolesStatus } = useSession();
  const access = useMemo(() => getDashboardAccess(roles, providerTypes), [roles, providerTypes]);
  return { status: rolesStatus, access };
}

/** False for doctors and pet shop owners. The server refuses them too. */
export function useCanUseAssistant(): boolean {
  return canUseAssistant(useDashboardAccess().access);
}
