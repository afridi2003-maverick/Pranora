import React from 'react';
import type { Metadata } from 'next';
import { isValidLocale, DEFAULT_LOCALE } from '@pranora/i18n';
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildStoreJsonLd,
} from '../../../lib/seo';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  return buildPageMetadata({
    locale,
    path: '/shop',
    titleBn: 'প্রাণোরা শপ — বিড়াল ও কুকুরের খাবার, ক্যাট লিটার ও আনুষঙ্গিক',
    titleEn: 'Pranora Shop — Pet Food, Cat Litter, Grooming & Supplies Bangladesh',
    descriptionBn:
      'বাংলাদেশে বিড়াল ও কুকুরের আসল ড্রাই ও ওয়েট ফুড, ক্যাট লিটার, খেলনা, ক্যারিয়ার ও স্বাস্থ্য সাপ্লিমেন্ট। bKash, Nagad ও ক্যাশ অন ডেলিভারি।',
    descriptionEn:
      'Shop authentic cat food, dog food, cat litter, grooming essentials, and pet supplies across Bangladesh with bKash, Nagad, cards, and COD.',
    keywords: [
      'pet shop Bangladesh',
      'cat food Dhaka',
      'dog food Bangladesh',
      'cat litter',
      'পেট শপ',
      'বিড়ালের খাবার',
    ],
  });
}

export default async function ShopLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: requested } = await params;
  const locale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  const storeJsonLd = buildStoreJsonLd(locale);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: locale === 'bn' ? 'হোম' : 'Home', url: `/${locale}` },
    { name: locale === 'bn' ? 'প্রাণোরা শপ' : 'Pranora Shop', url: `/${locale}/shop` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}
