/**
 * Whether the bearer token is a service_role key.
 * It only reads the role: Supabase has already checked the signature, because verify_jwt is on
 * for this function in supabase/config.toml. Never turn that off while this check is used.
 */
export function isServiceRoleToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const claims = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')));
    return claims?.role === 'service_role';
  } catch {
    return false;
  }
}
