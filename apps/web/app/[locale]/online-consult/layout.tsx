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
    path: '/online-consult',
    titleBn: 'অনলাইন ভেট পরামর্শ (অডিও ও ভিডিও কল) — তাৎক্ষণিক পশু চিকিৎসা',
    titleEn: 'Online Vet Consultation (Audio & Video Tele-Vet) Bangladesh',
    descriptionBn:
      'ঘরে বসেই যাচাইকৃত পশু চিকিৎসকের সাথে অডিও বা ভিডিও কলে পরামর্শ নিন এবং ডিজিটাল প্রেসক্রিপশন পান।',
    descriptionEn:
      'Consult verified Bangladeshi veterinarians via live audio or video call and receive official digital prescriptions.',
    keywords: ['tele-vet Bangladesh', 'online vet call', 'অনলাইন ভেট', 'পশু চিকিৎসক কল'],
  });
}

export default async function OnlineConsultLayout({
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
    name: locale === 'bn' ? 'প্রাণোরা অনলাইন ভেট পরামর্শ' : 'Pranora Online Tele-Vet Consultation',
    description:
      locale === 'bn'
        ? 'পোষা প্রাণী ও খামারের পশুর জন্য অডিও এবং ভিডিও টেলি-ভেট পরামর্শ।'
        : 'Live audio and video tele-vet consultations for pets and livestock in Bangladesh.',
    path: '/online-consult',
    serviceType: 'Veterinary Telemedicine',
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: locale === 'bn' ? 'হোম' : 'Home', url: `/${locale}` },
    { name: locale === 'bn' ? 'অনলাইন পরামর্শ' : 'Online Consultation', url: `/${locale}/online-consult` },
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
