import { signinPath, type SigninRole } from '@pranora/api';
import { safeNextPath } from './safeNextPath';

export { safeNextPath };

function withNext(base: string, next?: string): string {
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}

export function loginHref(locale: string, next?: string): string {
  return withNext(`/${locale}/login`, next);
}

export function signupHref(locale: string, next?: string): string {
  return withNext(`/${locale}/signup`, next);
}

/** Sends people on to the dashboard of their role. */
export function dashboardPath(locale: string): string {
  return `/${locale}/dashboard`;
}

/** Where to go once signed in: the role they chose, the page they came from, or their dashboard. */
export function afterSignInPath(locale: string, role: SigninRole | null = null): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return signinPath(role, safeNextPath(next, '') || null, dashboardPath(locale));
}
