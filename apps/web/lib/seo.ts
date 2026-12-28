import type { Metadata } from 'next';
import { PRANORA_CORE_FAQS, type FaqEntry } from '@pranora/api';

export const SITE_URL = 'https://pranora.com.bd';
export const SITE_NAME = 'Pranora · প্রাণোরা';

// Canonical FAQ content now lives in the shared layer (@pranora/api) so the
// on-device assistant (web + Expo) and this SEO markup share one source.
export { PRANORA_CORE_FAQS };
export type { FaqEntry };

export function buildPageMetadata(opts: {
  locale: 'bn' | 'en';
  path: string;
  titleBn: string;
  titleEn: string;
  descriptionBn: string;
  descriptionEn: string;
  keywords?: string[];
}): Metadata {
  const isBn = opts.locale === 'bn';
  const title = isBn ? opts.titleBn : opts.titleEn;
  const description = isBn ? opts.descriptionBn : opts.descriptionEn;
  const cleanPath = opts.path.startsWith('/') ? opts.path : `/${opts.path}`;
  const canonicalPath = `/${opts.locale}${cleanPath === '/' ? '' : cleanPath}`;

  return {
    title,
    description,
    keywords: opts.keywords,
    alternates: {
      canonical: `${SITE_URL}${canonicalPath}`,
      languages: {
        'bn-BD': `${SITE_URL}/bn${cleanPath === '/' ? '' : cleanPath}`,
        'en-BD': `${SITE_URL}/en${cleanPath === '/' ? '' : cleanPath}`,
        'x-default': `${SITE_URL}/bn${cleanPath === '/' ? '' : cleanPath}`,
      },
    },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${canonicalPath}`,
      siteName: SITE_NAME,
      locale: isBn ? 'bn_BD' : 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export function buildOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Pranora',
    alternateName: 'প্রাণোরা',
    url: SITE_URL,
    email: 'support@pranora.com.bd',
    areaServed: {
      '@type': 'Country',
      name: 'Bangladesh',
    },
    knowsAbout: [
      'Khamari Livestock and Poultry Veterinary Care',
      'Veterinary Telemedicine in Bangladesh',
      'Pet Care, Vaccination, and Grooming',
      'Pet Shop, Pet Food, and Supplies',
      'Animal Rescue and Verified Pet Adoption',
    ],
  };
}

export function buildWebsiteJsonLd(locale: 'bn' | 'en') {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/${locale}`,
    inLanguage: locale === 'bn' ? 'bn-BD' : 'en-BD',
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/${locale}/services?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildFaqJsonLd(locale: 'bn' | 'en', faqs: FaqEntry[] = PRANORA_CORE_FAQS) {
  const isBn = locale === 'bn';
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: isBn ? item.questionBn : item.questionEn,
      acceptedAnswer: {
        '@type': 'Answer',
        text: isBn ? item.answerBn : item.answerEn,
      },
    })),
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; url: string }>
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url.startsWith('http') ? item.url : `${SITE_URL}${item.url}`,
    })),
  };
}

export function buildVeterinaryServiceJsonLd(opts: {
  locale: 'bn' | 'en';
  name: string;
  description: string;
  path: string;
  serviceType: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VeterinaryCare',
    name: opts.name,
    description: opts.description,
    url: `${SITE_URL}/${opts.locale}${opts.path}`,
    areaServed: {
      '@type': 'Country',
      name: 'Bangladesh',
    },
    availableLanguage: ['bn', 'en'],
    medicalSpecialty: opts.serviceType,
  };
}

export function buildStoreJsonLd(locale: 'bn' | 'en') {
  const isBn = locale === 'bn';
  return {
    '@context': 'https://schema.org',
    '@type': 'PetStore',
    name: isBn ? 'প্রাণোরা পেট শপ' : 'Pranora Pet Shop',
    description: isBn
      ? 'বাংলাদেশে বিড়াল ও কুকুরের খাবার, ক্যাট লিটার, গ্রুমিং সামগ্রী ও পোষ্য আনুষঙ্গিক।'
      : 'Pet food, cat litter, grooming supplies, and accessories across Bangladesh.',
    url: `${SITE_URL}/${locale}/shop`,
    priceRange: '৳৳',
    currenciesAccepted: 'BDT',
    paymentAccepted: 'bKash, Nagad, Rocket, Credit Card, Cash on Delivery',
    areaServed: {
      '@type': 'Country',
      name: 'Bangladesh',
    },
  };
}
