import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://pranora.com.bd';
  const locales = ['bn', 'en'] as const;

  // Most services need an account, so search engines only get the open pages
  const coreRoutes = ['', '/shop', '/terms', '/privacy'];

  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/llms.txt`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
  ];

  for (const route of coreRoutes) {
    for (const locale of locales) {
      entries.push({
        url: `${baseUrl}/${locale}${route}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: route === '' ? 1.0 : 0.5,
        alternates: {
          languages: {
            bn: `${baseUrl}/bn${route}`,
            en: `${baseUrl}/en${route}`,
          },
        },
      });
    }
  }

  return entries;
}
