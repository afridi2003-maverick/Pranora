/**
 * Only same-site paths are allowed as a return address, so a crafted link
 * cannot send someone to another website after they sign in.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return fallback;
  }
  return next;
}

export function loginHref(locale: string, next?: string): string {
  const base = `/${locale}/login`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}
