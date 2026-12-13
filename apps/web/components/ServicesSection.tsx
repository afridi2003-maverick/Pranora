'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useLocale } from '@pranora/i18n';
import {
  Stethoscope,
  Syringe,
  Sparkles,
  Video,
  PawPrint,
  Bell,
  BookOpen,
  GraduationCap,
  Footprints,
  HeartHandshake,
  Siren,
  ShoppingBag,
  ArrowUpRight,
  Leaf,
  type LucideIcon,
} from '@pranora/ui';

type GroupTone = 'health' | 'care' | 'community' | 'shopping';

interface ServiceItem {
  id: string;
  href: string;
  icon: LucideIcon;
  titleBn: string;
  titleEn: string;
  subtitleBn: string;
  subtitleEn: string;
  featured?: boolean;
  badgeBn?: string;
  badgeEn?: string;
  badgeTone?: 'new' | 'urgent';
}

interface ServiceGroup {
  id: GroupTone;
  headingBn: string;
  headingEn: string;
  descriptionBn: string;
  descriptionEn: string;
  primaryHref: string;
  image: {
    // Swap image files in apps/web/public/images/ anytime without touching JSX
    src: string;
    width: number;
    height: number;
    altBn: string;
    altEn: string;
  };
  heroIcon: LucideIcon;
  items: ServiceItem[];
}

export const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: 'health',
    headingBn: 'স্বাস্থ্য',
    headingEn: 'Health',
    descriptionBn: 'যাচাইকৃত ভেট, টিকা রেকর্ড, অনলাইন পরামর্শ ও তাৎক্ষণিক AI সহায়ক।',
    descriptionEn: 'Verified vets, vaccine records, online consults, and instant AI guidance.',
    primaryHref: '/clinics',
    image: {
      src: '/images/bento-health.webp',
      width: 1200,
      height: 900,
      altBn: 'পরিচ্ছন্ন ক্লিনিকে স্টেথোস্কোপ দিয়ে কুকুরের স্বাস্থ্য পরীক্ষা করছেন পশু চিকিৎসক',
      altEn: 'Veterinarian examining a dog with a stethoscope in a clean clinic',
    },
    heroIcon: Stethoscope,
    items: [
      {
        id: 'ai-vet',
        href: '/assistant',
        icon: Sparkles,
        titleBn: 'AI ভেট সহায়ক',
        titleEn: 'AI Vet Assistant',
        subtitleBn: 'তাৎক্ষণিক প্রাথমিক পরামর্শ',
        subtitleEn: 'Instant primary pet care guidance',
        featured: true,
        badgeBn: 'নতুন',
        badgeEn: 'New',
        badgeTone: 'new',
      },
      {
        id: 'vet-clinic',
        href: '/clinics',
        icon: Stethoscope,
        titleBn: 'ভেট ক্লিনিক',
        titleEn: 'Vet Clinics',
        subtitleBn: 'কাছের হাসপাতাল ও অ্যাপয়েন্টমেন্ট',
        subtitleEn: 'Nearby hospitals & appointments',
      },
      {
        id: 'vaccination',
        href: '/vaccination',
        icon: Syringe,
        titleBn: 'টিকা ও চিকিৎসা',
        titleEn: 'Vaccines & Health',
        subtitleBn: 'টিকার সময়সূচি ও রেকর্ড',
        subtitleEn: 'Vaccine schedules & records',
      },
      {
        id: 'online-consult',
        href: '/online-consult',
        icon: Video,
        titleBn: 'অনলাইন পরামর্শ',
        titleEn: 'Online Consult',
        subtitleBn: 'ভিডিও ও অডিও ভেট পরামর্শ',
        subtitleEn: 'Video & audio vet consultation',
      },
    ],
  },
  {
    id: 'care',
    headingBn: 'যত্ন',
    headingEn: 'Care',
    descriptionBn: 'পোষা প্রাণীর প্রোফাইল, রিমাইন্ডার, ট্রেনিং এবং সিটিং ও ওয়াকিং।',
    descriptionEn: 'Pet profiles, daily reminders, training, sitting, and walking.',
    primaryHref: '/pets',
    image: {
      src: '/images/bento-care.webp',
      width: 1200,
      height: 900,
      altBn: 'সকালের রোদে সবুজ পার্কে পোষা কুকুরকে নিয়ে হাঁটছেন অভিভাবক',
      altEn: 'Pet parent walking a happy dog in a leafy park in warm morning light',
    },
    heroIcon: PawPrint,
    items: [
      {
        id: 'my-pets',
        href: '/pets',
        icon: PawPrint,
        titleBn: 'আমার পোষা প্রাণী',
        titleEn: 'My Pets',
        subtitleBn: 'প্রোফাইল, QR ও মালিকানা',
        subtitleEn: 'Profiles, QR & ownership',
      },
      {
        id: 'reminders',
        href: '/reminders',
        icon: Bell,
        titleBn: 'রিমাইন্ডার',
        titleEn: 'Reminders',
        subtitleBn: 'ওষুধ, খাবার ও টিকার অ্যালার্ট',
        subtitleEn: 'Meds, feeding & vaccine alerts',
      },
      {
        id: 'care-tips',
        href: '/tips',
        icon: BookOpen,
        titleBn: 'যত্ন ও পরামর্শ',
        titleEn: 'Care Tips',
        subtitleBn: 'খাদ্য, আবহাওয়া ও স্বাস্থ্য গাইড',
        subtitleEn: 'Nutrition, weather & health guides',
      },
      {
        id: 'pet-training',
        href: '/training',
        icon: GraduationCap,
        titleBn: 'পেট ট্রেনিং',
        titleEn: 'Pet Training',
        subtitleBn: 'ওবিডিয়েন্স ও আচরণ শিক্ষা',
        subtitleEn: 'Obedience & behavior training',
      },
      {
        id: 'pet-sitting',
        href: '/sitting',
        icon: Footprints,
        titleBn: 'সিটিং ও ওয়াকিং',
        titleEn: 'Sitting & Walking',
        subtitleBn: 'যাচাইকৃত পেট সিটার ও ওয়াকার',
        subtitleEn: 'Verified pet sitters & walkers',
      },
    ],
  },
  {
    id: 'community',
    headingBn: 'কমিউনিটি',
    headingEn: 'Community',
    descriptionBn: 'আহত প্রাণীর দ্রুত উদ্ধার রিপোর্ট ও যাচাইকৃত দত্তক পোর্টাল।',
    descriptionEn: 'Rapid injured-animal rescue reporting and verified pet adoption.',
    primaryHref: '/adoption',
    image: {
      src: '/images/bento-community.webp',
      width: 1200,
      height: 900,
      altBn: 'উদ্ধারকৃত দেশি কুকুরকে পরম মমতায় জড়িয়ে ধরে আছেন স্বেচ্ছাসেবক',
      altEn: 'Rescue volunteer gently hugging a rescued local dog in a sunlit courtyard',
    },
    heroIcon: HeartHandshake,
    items: [
      {
        id: 'rescue-report',
        href: '/rescue/report',
        icon: Siren,
        titleBn: 'উদ্ধার রিপোর্ট',
        titleEn: 'Rescue Report',
        subtitleBn: 'আহত প্রাণীর তথ্য জানান',
        subtitleEn: 'Report an injured animal immediately',
        featured: true,
        badgeBn: 'জরুরি',
        badgeEn: 'Urgent',
        badgeTone: 'urgent',
      },
      {
        id: 'adoption',
        href: '/adoption',
        icon: HeartHandshake,
        titleBn: 'দত্তক পোর্টাল',
        titleEn: 'Adoption Portal',
        subtitleBn: 'যাচাইকৃত প্রাণীদের দত্তক নিন',
        subtitleEn: 'Adopt verified rescued pets',
      },
    ],
  },
  {
    id: 'shopping',
    headingBn: 'শপিং',
    headingEn: 'Shopping',
    descriptionBn: 'প্রাণীর পুষ্টিকর খাবার, ওষুধ ও দৈনন্দিন প্রয়োজনীয় এক্সেসরিজ।',
    descriptionEn: 'Nutritious pet food, medicine, and daily care accessories.',
    primaryHref: '/shop',
    image: {
      src: '/images/bento-shopping.webp',
      width: 1200,
      height: 900,
      altBn: 'কাঠের টেবিলে সাজানো পোষা প্রাণীর খাবার, বাটি, কলার ও খেলনা',
      altEn: 'Pet food bowls, leather collar, leash, brush, and toys arranged on a wooden table',
    },
    heroIcon: ShoppingBag,
    items: [
      {
        id: 'pet-shop',
        href: '/shop',
        icon: ShoppingBag,
        titleBn: 'পেট শপ',
        titleEn: 'Pet Shop',
        subtitleBn: 'খাবার, ওষুধ ও এক্সেসরিজ',
        subtitleEn: 'Food, medicine & accessories',
      },
    ],
  },
];

export function ServicesSection() {
  const { locale, isBangla } = useLocale();

  return (
    <section
      aria-labelledby="all-services-heading"
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-stroke-subtle bg-app-card text-xs font-medium text-content-secondary">
            <span className="w-1.5 h-1.5 rounded-full bg-accent" aria-hidden="true" />
            {isBangla ? 'সকল সেবা' : 'All Services'}
          </span>
          <h2 id="all-services-heading" className="section-title text-content-primary">
            {isBangla ? 'এক প্ল্যাটফর্মে সম্পূর্ণ পেট কেয়ার' : 'Complete care in one place'}
          </h2>
        </div>

        <Link
          href={`/${locale}/services`}
          className="group inline-flex items-center gap-1.5 self-start sm:self-auto px-4 py-2 rounded-full border border-stroke-medium bg-app-card hover:bg-app-elevated text-xs font-semibold text-content-primary transition-colors"
        >
          <span>{isBangla ? 'সব সেবা দেখুন' : 'Explore all services'}</span>
          <ArrowUpRight className="w-3.5 h-3.5 arrow-nudge" aria-hidden="true" />
        </Link>
      </div>

      {/* 2-Column x 4-Row Checkerboard Bento */}
      <div className="space-y-3">
        {SERVICE_GROUPS.map((group, rowIndex) => {
          const isEvenRow = rowIndex % 2 === 0;
          const HeroIcon = group.heroIcon;

          const photoCard = (
            <div
              className={`group relative aspect-[4/3] min-h-[260px] md:min-h-[340px] w-full rounded-[16px] border border-stroke-subtle bg-[#e8efe9] overflow-hidden flex flex-col justify-between p-5 sm:p-6 order-1 ${
                isEvenRow ? 'md:order-1' : 'md:order-2'
              }`}
            >
              <Image
                src={group.image.src}
                alt={isBangla ? group.image.altBn : group.image.altEn}
                width={group.image.width}
                height={group.image.height}
                loading="lazy"
                sizes="(max-width: 768px) 100vw, 620px"
                className="absolute inset-0 w-full h-full object-cover img-hover-zoom"
              />

              {/* Soft dark top & bottom gradients so overlay chip, icon & count stay readable */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65 pointer-events-none"
              />

              <div className="relative z-10 flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                  {isBangla ? group.headingBn : group.headingEn}
                </span>
                <span className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-[#6FAF7A]">
                  <HeroIcon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>

              <div className="relative z-10 flex items-center justify-between text-xs font-medium text-white/90">
                <span>
                  {group.items.length} {isBangla ? 'টি সেবা' : 'services'}
                </span>
              </div>
            </div>
          );

          const textCard = (
            <div
              className={`relative min-h-[320px] md:min-h-[340px] rounded-[20px] border border-stroke-subtle bg-app-card overflow-hidden p-6 sm:p-8 flex flex-col items-center justify-center text-center gap-5 order-2 ${
                isEvenRow ? 'md:order-2' : 'md:order-1'
              }`}
            >
              {/* Very faint leaf & paw silhouettes in the background */}
              <Leaf
                aria-hidden="true"
                className="absolute -bottom-6 -left-6 w-36 h-36 text-content-primary opacity-[0.03] rotate-12 pointer-events-none"
                strokeWidth={1}
              />
              <PawPrint
                aria-hidden="true"
                className="absolute -top-6 -right-6 w-36 h-36 text-content-primary opacity-[0.03] -rotate-12 pointer-events-none"
                strokeWidth={1}
              />

              <div className="relative z-10 space-y-2 max-w-md">
                <h3 className="text-2xl sm:text-[28px] font-medium text-content-primary">
                  {isBangla ? group.headingBn : group.headingEn}
                </h3>
                <p className="text-sm text-content-secondary leading-relaxed">
                  {isBangla ? group.descriptionBn : group.descriptionEn}
                </p>
              </div>

              {/* Linked chips for every service in this category */}
              <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 max-w-lg">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isUrgent = item.badgeTone === 'urgent';
                  const isNew = item.badgeTone === 'new';

                  return (
                    <Link
                      key={item.id}
                      href={`/${locale}${item.href}`}
                      title={isBangla ? item.subtitleBn : item.subtitleEn}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                        isUrgent
                          ? 'bg-[#D13B32]/15 border-[#D13B32]/45 text-[#B52F27] dark:text-[#ff8b84] hover:bg-[#D13B32]/25 font-semibold'
                          : isNew
                            ? 'bg-accent/15 border-accent/45 text-accent hover:bg-accent/25 font-semibold'
                            : 'bg-app-elevated/70 border-stroke-subtle text-content-primary hover:border-stroke-medium hover:bg-app-elevated'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{isBangla ? item.titleBn : item.titleEn}</span>
                      {item.badgeBn && (
                        <span
                          className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] leading-none font-semibold ${
                            isUrgent
                              ? 'bg-[#D13B32] text-white'
                              : 'bg-accent text-[#10140F]'
                          }`}
                        >
                          {isBangla ? item.badgeBn : item.badgeEn}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>

              <Link
                href={`/${locale}${group.primaryHref}`}
                className="group relative z-10 inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-stroke-medium bg-app-elevated/50 hover:bg-btn-primary hover:text-btn-primary-text text-xs font-semibold text-content-primary transition-colors"
              >
                <span>{isBangla ? 'আরও দেখুন' : 'Explore more'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 arrow-nudge" aria-hidden="true" />
              </Link>
            </div>
          );

          return (
            <div key={group.id} className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {photoCard}
              {textCard}
            </div>
          );
        })}
      </div>
    </section>
  );
}
