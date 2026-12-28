/**
 * Only same-site paths are allowed as a return address, so a crafted link
 * cannot send someone to another website after they sign in.
 * Browsers read "\" as "/" and skip tabs and line breaks, so "/<tab>/site" also leaves the site.
 */
export function safeNextPath(next: string | null | undefined, fallback: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || /[\\\u0000-\u001f]/.test(next)) {
    return fallback;
  }
  return next;
}
