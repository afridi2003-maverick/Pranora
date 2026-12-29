/**
 * Pages open to everyone. The shop sells without an account; every other service needs one,
 * so any path that is not listed here is locked.
 * Shared by web and mobile. This only decides what is shown; the database rules protect the data.
 */
const PUBLIC_PATHS = [
  '/login',
  '/signup',
  '/staff-login',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
  '/privacy',
  '/terms',
  '/shop',
  '/shop/signup',
  '/get-app',
  // The payment page sends a buyer without an account back here
  '/checkout/callback',
];

/** Accepts paths with or without a language, such as /bn/shop or /shop. */
export function isPublicPath(pathname: string): boolean {
  const path =
    pathname
      .replace(/[?#].*$/, '')
      .replace(/^\/(bn|en)(?=\/|$)/, '')
      .replace(/\/+$/, '') || '/';
  return path === '/' || PUBLIC_PATHS.includes(path);
}
