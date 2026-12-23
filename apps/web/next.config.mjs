/** @type {import('next').NextConfig} */

// AUDIT FIND-33: baseline Content-Security-Policy. Next.js injects inline
// bootstrap scripts without a nonce by default, so 'unsafe-inline' is required
// for the app to run; tightening to per-request nonces is a follow-up. The CSP
// still adds meaningful protection: frame-ancestors (clickjacking), object-src,
// base-uri, form-action, and a restricted connect-src.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
].join('; ');

const nextConfig = {
  reactStrictMode: true,
  eslint: {
    // eslint is not yet installed in this workspace; see AUDIT FIND-33 (needs
    // action: add eslint + config, then set this to false so lint gates builds).
    ignoreDuringBuilds: true,
  },
  transpilePackages: [
    '@pranora/types',
    '@pranora/validation',
    '@pranora/api',
    '@pranora/ui',
    '@pranora/i18n',
  ],
  images: {
    // AUDIT FIND-33/31: AVIF optimizer dropped until Next is patched for the
    // AVIF image-optimizer advisory. WebP retained.
    formats: ['image/webp'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(self)',
          },
          // AUDIT FIND-33: HSTS + CSP were missing.
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          { key: 'Content-Security-Policy', value: csp },
        ],
      },
    ];
  },
};

export default nextConfig;
