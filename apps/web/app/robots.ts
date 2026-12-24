import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/llms.txt'],
        disallow: ['/admin/', '/bn/admin/', '/en/admin/', '/api/', '/_next/'],
      },
    ],
    sitemap: 'https://pranora.com.bd/sitemap.xml',
    host: 'https://pranora.com.bd',
  };
}
