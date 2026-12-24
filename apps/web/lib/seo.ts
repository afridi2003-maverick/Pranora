import type { Metadata } from 'next';

export const SITE_URL = 'https://pranora.com.bd';
export const SITE_NAME = 'Pranora · প্রাণোরা';

export interface FaqEntry {
  questionBn: string;
  questionEn: string;
  answerBn: string;
  answerEn: string;
  category: 'khamari' | 'vet' | 'pet_care' | 'shop' | 'adoption';
}

export const PRANORA_CORE_FAQS: FaqEntry[] = [
  {
    category: 'khamari',
    questionBn: 'খামারি ও গবাদি পশুর জরুরি চিকিৎসা ও টিকা কীভাবে পাব?',
    questionEn: 'How do khamaris get emergency veterinary care and vaccines for cattle, goats, and poultry?',
    answerBn:
      'প্রাণোরার লাইভস্টক ও খামারি সেবা পেজ (/bn/services/livestock) থেকে গরু, মহিষ, ছাগল, ভেড়া ও হাঁস-মুরগির (রানীক্ষেত, গামবোরো, FMD, তড়কা/BQ/HS) DLS টিকা সিডিউল এবং নিকটস্থ লাইভস্টক ভেট ডাকতে পারবেন।',
    answerEn:
      'Through Pranora Livestock & Khamari Services (/en/services/livestock), dairy and poultry farmers can access DLS-aligned vaccine schedules (FMD, BQ, HS, Anthrax, Newcastle/Ranikhet, Gumboro) and request verified livestock vets for calving emergencies or herd treatment.',
  },
  {
    category: 'vet',
    questionBn: 'পোষা প্রাণী ও খামারের পশুর জন্য কি অনলাইন ভেট কল (অডিও/ভিডিও) করা যায়?',
    questionEn: 'Can I consult a verified veterinarian online via audio or video call on Pranora?',
    answerBn:
      'হ্যাঁ। অনলাইন পরামর্শ (/bn/online-consult) থেকে যাচাইকৃত ভেট নির্বাচন করে অডিও বা ভিডিও কলের মাধ্যমে প্রাথমিক পরামর্শ ও ডিজিটাল প্রেসক্রিপশন নিতে পারবেন। গুরুতর জরুরি অবস্থায় সরাসরি ২৪/৭ ইমার্জেন্সি ভেট ম্যাপ ব্যবহার করুন।',
    answerEn:
      'Yes. You can book a verified vet on Online Consultation (/en/online-consult) for live audio or video calls and receive a digital prescription. For life-threatening emergencies, use the 24/7 Emergency Vet locator immediately.',
  },
  {
    category: 'pet_care',
    questionBn: 'বাংলাদেশে বিড়াল ও কুকুরের মূল টিকা (Vaccine) কখন দিতে হয়?',
    questionEn: 'What is the recommended core vaccination schedule for cats and dogs in Bangladesh?',
    answerBn:
      'সাধারণত ৬–৮ সপ্তাহ বয়সে প্রথম কোর টিকা (বিড়ালের FVRCP ও কুকুরের DHPPi) শুরু হয়, ৩–৪ সপ্তাহ পরপর বুস্টার এবং ১২–১৬ সপ্তাহে জলাতঙ্ক (Rabies) টিকা দেওয়া হয়। প্রাণোরার টিকা ট্র্যাকারে স্বয়ংক্রিয় রিমাইন্ডার সেট করা যায়।',
    answerEn:
      'Core vaccines typically start at 6–8 weeks of age (FVRCP for cats, DHPPi for dogs) with boosters every 3–4 weeks, followed by Rabies at 12–16 weeks. Pranora Vaccination & Reminders automatically tracks due dates.',
  },
  {
    category: 'shop',
    questionBn: 'প্রাণোরা পেট শপে পোষা প্রাণীর খাবার, লিটার ও আনুষঙ্গিক কী কী পাওয়া যায়?',
    questionEn: 'What pet food, litter, and supplies are available in Pranora Pet Shop?',
    answerBn:
      'প্রাণোরা পেট শপে (/bn/shop) বিড়াল ও কুকুরের ড্রাই ও ওয়েট ফুড, বেন্টোনাইট/টোফু ক্যাট লিটার, গ্রুমিং সামগ্রী, ক্যারিয়ার এবং স্বাস্থ্য সাপ্লিমেন্ট পাওয়া যায়—bKash, Nagad, Rocket, কার্ড (SSLCommerz) ও ক্যাশ অন ডেলিভারিতে অর্ডার করা যায়।',
    answerEn:
      'Pranora Pet Shop (/en/shop) carries cat and dog dry/wet food, bentonite/tofu cat litter, grooming supplies, carriers, and supplements with SSLCommerz (bKash, Nagad, Rocket, cards) and Cash on Delivery.',
  },
  {
    category: 'adoption',
    questionBn: 'প্রাণোরায় দত্তক ও উদ্ধার প্রক্রিয়া কীভাবে নিরাপদ রাখা হয়?',
    questionEn: 'How does Pranora keep pet adoption and rescue reporting safe in Bangladesh?',
    answerBn:
      'প্রতিটি দত্তক আবেদন অনুমোদিত শেল্টার বা উদ্ধারকারী মানুষের হাতে যাচাই করেন—কোনো স্বয়ংক্রিয় AI সিদ্ধান্ত নেওয়া হয় না। জরুরি উদ্ধার রিপোর্ট দ্রুত নিকটস্থ উদ্ধারকারীদের কাছে পাঠানো হয়।',
    answerEn:
      'Every adoption application is reviewed manually by verified shelter staff or rescue guardians (never automated AI), followed by a two-sided handover. Urgent rescue reports alert nearby verified rescuers.',
  },
];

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
