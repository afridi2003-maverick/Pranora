import React from 'react';
import type { Metadata } from 'next';
import { isValidLocale, DEFAULT_LOCALE } from '@pranora/i18n';
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildVeterinaryServiceJsonLd,
} from '../../../../lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  return buildPageMetadata({
    locale,
    path: '/services/livestock',
    titleBn: 'খামারি ও লাইভস্টক ভেট সেবা — গরু, ছাগল, ডেইরি ও পোল্ট্রি চিকিৎসা',
    titleEn: 'Khamari & Livestock Vet Care — Dairy, Cattle, Goat & Poultry Services Bangladesh',
    descriptionBn:
      'বাংলাদেশের খামারিদের জন্য DLS অনুমোদিত টিকা সিডিউল (FMD, BQ, HS, রানীক্ষেত, গামবোরো), গবাদি পশুর জরুরি প্রসব ও পশু চিকিৎসক সেবা।',
    descriptionEn:
      'DLS-aligned livestock and poultry vaccination schedules, emergency calving, herd treatment, and verified khamari vets across Bangladesh.',
    keywords: [
      'খামারি',
      'গবাদি পশুর চিকিৎসা',
      'ডেইরি খামার',
      'পোল্ট্রি টিকা',
      'khamari Bangladesh',
      'livestock vet',
      'DLS vaccine schedule',
    ],
  });
}

export default async function LivestockLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: requested } = await params;
  const locale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  const serviceJsonLd = buildVeterinaryServiceJsonLd({
    locale,
    name:
      locale === 'bn'
        ? 'প্রাণোরা খামারি ও লাইভস্টক ভেট সেবা'
        : 'Pranora Khamari & Livestock Veterinary Service',
    description:
      locale === 'bn'
        ? 'গরু, মহিষ, ছাগল, ভেড়া ও হাঁস-মুরগির জন্য ভেটেরিনারি চিকিৎসা ও DLS টিকা।'
        : 'Veterinary treatment and DLS vaccination for cattle, goats, sheep, and poultry in Bangladesh.',
    path: '/services/livestock',
    serviceType: 'Livestock and Poultry Veterinary Medicine',
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: locale === 'bn' ? 'হোম' : 'Home', url: `/${locale}` },
    { name: locale === 'bn' ? 'সেবাসমূহ' : 'Services', url: `/${locale}/services` },
    { name: locale === 'bn' ? 'খামারি ও লাইভস্টক' : 'Livestock & Khamari', url: `/${locale}/services/livestock` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}
