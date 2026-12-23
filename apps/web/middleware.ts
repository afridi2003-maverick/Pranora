import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionJwt } from './lib/jwt';

const PUBLIC_PAGE_SEGMENTS = new Set([
  'login',
  'register',
  'forgot-password',
  'verify-email',
]);

function detectLocale(pathname: string): 'bn' | 'en' {
  const seg = pathname.split('/')[1];
  return seg === 'en' ? 'en' : 'bn';
}

function isPublicPage(pathname: string): boolean {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length < 2) return false;
  if (PUBLIC_PAGE_SEGMENTS.has(parts[1]!)) return true;
  if (parts[1] === 'auth' && parts[2] === 'callback') return true;
  return false;
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // Allow Next.js internals and static public metadata
  if (
    pathname.startsWith('/_next/') ||
    pathname === '/favicon.ico' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname === '/manifest.webmanifest'
  ) {
    return NextResponse.next();
  }

  // Public auth endpoints and health check
  if (
    pathname.startsWith('/api/auth/') ||
    pathname === '/api/health'
  ) {
    return NextResponse.next();
  }

  const cookieToken = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authHeader = req.headers.get('authorization');
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : null;

  const token = bearerToken || cookieToken || null;
  const payload = await verifySessionJwt(token);

  // API endpoints: require valid session (except token-based link confirm handled inside verification route)
  if (pathname.startsWith('/api/')) {
    if (pathname === '/api/email/verification' && req.method === 'POST') {
      return NextResponse.next();
    }

    if (!payload) {
      return NextResponse.json(
        { error: 'Unauthorized: authentication required' },
        { status: 401 }
      );
    }

    if (
      pathname.startsWith('/api/admin/') &&
      payload.role !== 'admin' &&
      !payload.roles.includes('admin')
    ) {
      return NextResponse.json(
        { error: 'Forbidden: admin access required' },
        { status: 403 }
      );
    }

    return NextResponse.next();
  }

  // Page routes: public only for Login / Register / Forgot Password / Verify Email / Callback
  if (isPublicPage(pathname)) {
    return NextResponse.next();
  }

  const locale = detectLocale(pathname);

  if (!payload) {
    const loginUrl = new URL(`/${locale}/login`, req.url);
    if (pathname !== '/' && pathname !== `/${locale}`) {
      loginUrl.searchParams.set('next', `${pathname}${search}`);
    }
    const res = NextResponse.redirect(loginUrl);
    if (cookieToken) {
      res.cookies.delete(SESSION_COOKIE_NAME);
    }
    return res;
  }

  if (pathname === '/') {
    return NextResponse.redirect(new URL(`/${locale}`, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
