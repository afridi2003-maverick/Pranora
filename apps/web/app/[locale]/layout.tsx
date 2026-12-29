import React from 'react';
import type { Metadata } from 'next';
import { LocaleProvider, isValidLocale, DEFAULT_LOCALE } from '@pranora/i18n';
import { AppIntro } from '../../components/AppIntro';
import { AppShell } from '../../components/AppShell';
import { IncomingCall } from '../../features/calls';
import {
  buildOrganizationJsonLd,
  buildPageMetadata,
  buildWebsiteJsonLd,
} from '../../lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requested } = await params;
  const activeLocale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  return buildPageMetadata({
    locale: activeLocale,
    path: '/',
    titleBn: 'প্রাণোরা — খামারি, ভেটেরিনারি চিকিৎসা, পোষা প্রাণীর যত্ন ও প্রাণোরা শপ',
    titleEn: 'Pranora — Khamari Livestock, Veterinary Care, Pet Care & Pranora Shop Bangladesh',
    descriptionBn:
      'বাংলাদেশে খামারি (ডেইরি, পোল্ট্রি, গবাদি পশু), যাচাইকৃত পশু চিকিৎসক, ২৪/৭ জরুরি ভেট, অনলাইন পরামর্শ, টিকা, গ্রুমিং, পেট ফুড ও পেট শপের বিশ্বস্ত প্ল্যাটফর্ম।',
    descriptionEn:
      'Bangladesh veterinary, khamari (dairy, poultry & livestock), tele-vet consultation, pet care, grooming, vaccination, and food supplies platform.',
    keywords: [
      'Pranora',
      'প্রাণোরা',
      'খামারি',
      'গবাদি পশুর চিকিৎসা',
      'পোল্ট্রি টিকা',
      'পোষা প্রাণীর খাবার',
      'vet clinic Bangladesh',
      'pet shop Dhaka',
      'khamari livestock vet',
    ],
  });
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: requested } = await params;
  const activeLocale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  const orgJsonLd = buildOrganizationJsonLd();
  const webJsonLd = buildWebsiteJsonLd(activeLocale);

  return (
    <LocaleProvider initialLocale={activeLocale}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webJsonLd) }}
      />
      <AppIntro />
      <AppShell>{children}</AppShell>
      <IncomingCall />
    </LocaleProvider>
  );
}
