import { signinPath } from '@pranora/api';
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

/** Where to go once signed in: the page they came from, or the dashboard of their role. */
export function afterSignInPath(locale: string): string {
  const next = new URLSearchParams(window.location.search).get('next');
  return signinPath(safeNextPath(next, '') || null, dashboardPath(locale));
}
