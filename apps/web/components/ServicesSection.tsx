'use client';

import React from 'react';
import Link from 'next/link';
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
  ArrowRight,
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
  items: ServiceItem[];
}

const TONE_STYLES: Record<
  GroupTone,
  {
    headingDot: string;
    cardBg: string;
    iconBox: string;
    featuredBg: string;
    featuredBorder: string;
    featuredIconBox: string;
  }
> = {
  health: {
    headingDot: 'bg-sky-500',
    cardBg: 'bg-sky-50/45 hover:bg-sky-50/80 dark:bg-sky-950/20 dark:hover:bg-sky-950/35',
    iconBox: 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300',
    featuredBg:
      'bg-gradient-to-br from-emerald-50 via-sky-50/70 to-white dark:from-emerald-950/50 dark:via-sky-950/30 dark:to-neutral-900',
    featuredBorder: 'border-emerald-300 dark:border-emerald-700',
    featuredIconBox: 'bg-[#2F7B53] text-white shadow-sm',
  },
  care: {
    headingDot: 'bg-[#2F7B53]',
    cardBg: 'bg-emerald-50/45 hover:bg-emerald-50/80 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/35',
    iconBox: 'bg-emerald-100 text-[#256E4C] dark:bg-emerald-900/60 dark:text-emerald-300',
    featuredBg: 'bg-emerald-50 dark:bg-emerald-950/40',
    featuredBorder: 'border-emerald-300 dark:border-emerald-700',
    featuredIconBox: 'bg-[#2F7B53] text-white',
  },
  community: {
    headingDot: 'bg-orange-500',
    cardBg: 'bg-orange-50/45 hover:bg-orange-50/80 dark:bg-orange-950/20 dark:hover:bg-orange-950/35',
    iconBox: 'bg-orange-100 text-orange-700 dark:bg-orange-900/60 dark:text-orange-300',
    featuredBg:
      'bg-gradient-to-br from-orange-50 via-red-50/60 to-white dark:from-orange-950/50 dark:via-red-950/30 dark:to-neutral-900',
    featuredBorder: 'border-orange-300 dark:border-orange-700',
    featuredIconBox: 'bg-red-600 text-white shadow-sm',
  },
  shopping: {
    headingDot: 'bg-purple-500',
    cardBg: 'bg-purple-50/45 hover:bg-purple-50/80 dark:bg-purple-950/20 dark:hover:bg-purple-950/35',
    iconBox: 'bg-purple-100 text-purple-700 dark:bg-purple-900/60 dark:text-purple-300',
    featuredBg: 'bg-purple-50 dark:bg-purple-950/40',
    featuredBorder: 'border-purple-300 dark:border-purple-700',
    featuredIconBox: 'bg-purple-600 text-white',
  },
};

export const SERVICE_GROUPS: ServiceGroup[] = [
  {
    id: 'health',
    headingBn: 'স্বাস্থ্য',
    headingEn: 'Health',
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
      className="w-full space-y-6"
      style={{ fontFamily: '"Hind Siliguri", "Noto Sans Bengali", var(--font-bangla), sans-serif' }}
    >
      {/* Page / Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2
            id="all-services-heading"
            className="text-2xl font-bold text-[#1f2a24] dark:text-white tracking-tight"
          >
            {isBangla ? 'সকল সেবা' : 'All Services'}
          </h2>
          <p className="text-[14px] text-[#5a6b60] dark:text-neutral-400">
            {isBangla
              ? 'আপনার পোষা প্রাণীর প্রয়োজনে যেকোনো সেবা বেছে নিন'
              : 'Choose any service for your pet care needs'}
          </p>
        </div>
        <Link
          href={`/${locale}/services`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2F7B53] dark:text-lime-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7B53] rounded-md px-1"
        >
          <span>{isBangla ? 'সব দেখুন' : 'View all'}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {/* Grouped Sections */}
      <div className="space-y-7">
        {SERVICE_GROUPS.map((group) => {
          const tone = TONE_STYLES[group.id];
          return (
            <div key={group.id} className="space-y-3">
              {/* Small Section Heading */}
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${tone.headingDot}`} aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5a6b60] dark:text-neutral-400">
                  {isBangla ? group.headingBn : group.headingEn}
                </h3>
              </div>

              {/* Responsive Grid: 1-2 mobile, 2 tablet, 4 desktop — zero horizontal overflow */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isFeatured = Boolean(item.featured);

                  return (
                    <Link
                      key={item.id}
                      href={`/${locale}${item.href}`}
                      className={`group relative flex items-center justify-between gap-3 p-4 rounded-[16px] border transition-all duration-200 min-w-0 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7B53] focus-visible:ring-offset-2 ${
                        isFeatured
                          ? `sm:col-span-2 ${tone.featuredBg} ${tone.featuredBorder}`
                          : `border-[#e3eae5] dark:border-neutral-800 ${tone.cardBg}`
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                            isFeatured ? tone.featuredIconBox : tone.iconBox
                          }`}
                        >
                          <Icon className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[15px] font-bold text-[#1f2a24] dark:text-white leading-snug">
                              {isBangla ? item.titleBn : item.titleEn}
                            </span>
                            {item.badgeBn && (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                                  item.badgeTone === 'urgent'
                                    ? 'bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300'
                                    : 'bg-emerald-100 text-[#256E4C] dark:bg-emerald-900/60 dark:text-lime-300'
                                }`}
                              >
                                {isBangla ? item.badgeBn : item.badgeEn}
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] text-[#5a6b60] dark:text-neutral-400 leading-snug line-clamp-2">
                            {isBangla ? item.subtitleBn : item.subtitleEn}
                          </p>
                        </div>
                      </div>

                      <ArrowRight
                        className="w-4 h-4 text-[#5a6b60] dark:text-neutral-500 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#2F7B53]"
                        aria-hidden="true"
                      />
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
