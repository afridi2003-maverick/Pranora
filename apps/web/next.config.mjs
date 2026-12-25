const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || 'http://127.0.0.1:54321';
const isDev = process.env.NODE_ENV === 'development';
// The map downloads its pictures from one of these. Keep in step with features/map/useMapLibre.ts.
const mapTiles = 'https://tile.openstreetmap.org https://api.maptiler.com';

// Next.js puts small scripts and styles inside the page, so 'unsafe-inline' has to stay for
// those two. Everything else is limited to this site and its own Supabase project.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace(/^http/, 'ws')} ${mapTiles}${isDev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    // CI runs ESLint as its own step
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
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(self), microphone=(self), geolocation=(self)',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
