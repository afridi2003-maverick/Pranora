import { useSession } from './useSession';

/** Only pet owners report a lost pet. Visitors may start, and are asked to sign in. The database checks it again. */
export function useCanReportLost(): boolean {
  const { isAuthenticated, roles } = useSession();
  return !isAuthenticated || roles.some((r) => r.role === 'owner' && r.status === 'verified');
}
