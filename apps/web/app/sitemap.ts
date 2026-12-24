import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://pranora.com.bd';
  const locales = ['bn', 'en'] as const;

  const coreRoutes = [
    '',
    '/map',
    '/emergency',
    '/clinics',
    '/clinics/suggest',
    '/adoption',
    '/rescue/report',
    '/rescue/lost-found',
    '/services',
    '/services/grooming',
    '/services/boarding',
    '/services/home-visit',
    '/services/livestock',
    '/online-consult',
    '/shop',
    '/pet-taxi',
    '/tips',
    '/sitting',
    '/training',
    '/vaccination',
    '/assistant',
    '/terms',
    '/privacy',
  ];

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
        changeFrequency:
          route === '/map' || route === '/emergency' || route === '/shop'
            ? 'daily'
            : 'weekly',
        priority:
          route === ''
            ? 1.0
            : route === '/services/livestock' ||
                route === '/shop' ||
                route === '/clinics' ||
                route === '/emergency' ||
                route === '/map'
              ? 0.9
              : 0.7,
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
