import React from 'react';
import type { Metadata } from 'next';
import { isValidLocale, DEFAULT_LOCALE } from '@pranora/i18n';
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildVeterinaryServiceJsonLd,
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
    path: '/clinics',
    titleBn: 'যাচাইকৃত ভেটেরিনারি ক্লিনিক ও পশু হাসপাতাল — ঢাকা ও বাংলাদেশ',
    titleEn: 'Verified Veterinary Clinics & Pet Hospitals in Bangladesh',
    descriptionBn:
      'আপনার কাছের যাচাইকৃত পশু হাসপাতাল, ২৪/৭ জরুরি ভেট ক্লিনিক, টিকা কেন্দ্র এবং অ্যাপয়েন্টমেন্ট ও সিরিয়াল বুকিং।',
    descriptionEn:
      'Find verified veterinary clinics, 24/7 emergency animal hospitals, and book slot or serial appointments across Bangladesh.',
    keywords: ['vet clinic Dhaka', 'animal hospital Bangladesh', 'পশু হাসপাতাল', 'ভেট ক্লিনিক'],
  });
}

export default async function ClinicsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: requested } = await params;
  const locale = isValidLocale(requested) ? requested : DEFAULT_LOCALE;
  const vetJsonLd = buildVeterinaryServiceJsonLd({
    locale,
    name: locale === 'bn' ? 'প্রাণোরা ভেট ক্লিনিক ডিরেক্টরি' : 'Pranora Verified Vet Clinics',
    description:
      locale === 'bn'
        ? 'বাংলাদেশের যাচাইকৃত পশু হাসপাতাল ও ভেট ক্লিনিকের তালিকা।'
        : 'Directory of verified veterinary clinics and animal hospitals in Bangladesh.',
    path: '/clinics',
    serviceType: 'Veterinary Clinic Directory',
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: locale === 'bn' ? 'হোম' : 'Home', url: `/${locale}` },
    { name: locale === 'bn' ? 'ক্লিনিক' : 'Clinics', url: `/${locale}/clinics` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(vetJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {children}
    </>
  );
}
