'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { isPublicPath } from '@pranora/api';
import { SERVICE_INFO, formatNumber, useLocale } from '@pranora/i18n';
import { useSession } from '../hooks/useSession';
import { BiText } from './BiText';
import { JoinButtons, LockedNote } from './VisitorAccess';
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
  MapPin,
  type LucideIcon,
} from '@pranora/ui';
import { isPageOpen, useAppSettings } from '../hooks/useAppSettings';
import { useServiceStack } from '../hooks/useServiceStack';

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
      src: '/images/farm-health-cow.webp',
      width: 1200,
      height: 900,
      altBn: 'সবুজ মাঠে গরুর স্বাস্থ্য পরীক্ষা করছেন পশু চিকিৎসক',
      altEn: 'Veterinarian checking the health of a cow in a green pasture',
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
      {
        id: 'livestock',
        href: '/services/livestock',
        icon: Leaf,
        titleBn: 'গবাদিপশু সেবা',
        titleEn: 'Livestock Care',
        subtitleBn: 'গরু, ছাগল, হাঁস ও মুরগির চিকিৎসা',
        subtitleEn: 'Vet care for cattle, goats, ducks and chickens',
      },
      {
        id: 'home-visit',
        href: '/services/home-visit',
        icon: MapPin,
        titleBn: 'হোম ভিজিট',
        titleEn: 'Home Visit',
        subtitleBn: 'বাসায় গিয়ে ভেট চেকআপ',
        subtitleEn: 'At-home veterinary checkup',
      },
    ],
  },
  {
    id: 'care',
    headingBn: 'যত্ন',
    headingEn: 'Care',
    descriptionBn: 'রিমাইন্ডার, যত্নের পরামর্শ, ট্রেনিং এবং সিটিং ও ওয়াকিং।',
    descriptionEn: 'Daily reminders, care tips, training, sitting, and walking.',
    primaryHref: '/tips',
    image: {
      src: '/images/farm-care-goats.webp',
      width: 1200,
      height: 900,
      altBn: 'ধানখেতের আইল ধরে ছাগল ও ভেড়া নিয়ে হাঁটছেন কৃষক',
      altEn: 'Farmer leading a goat and a sheep along a path beside a rice field',
    },
    heroIcon: PawPrint,
    items: [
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
      {
        id: 'grooming',
        href: '/services/grooming',
        icon: Sparkles,
        titleBn: 'গ্রুমিং',
        titleEn: 'Grooming',
        subtitleBn: 'গোসল, লোম ছাঁটা ও নখ কাটা',
        subtitleEn: 'Bath, trim & hygiene care',
      },
      {
        id: 'boarding',
        href: '/services/boarding',
        icon: PawPrint,
        titleBn: 'পেট বোর্ডিং',
        titleEn: 'Pet Boarding',
        subtitleBn: 'নিরাপদ পেট হোস্টেল ও ডে-কেয়ার',
        subtitleEn: 'Trusted pet hostel & daycare',
      },
      {
        id: 'pet-taxi',
        href: '/pet-taxi',
        icon: MapPin,
        titleBn: 'পেট ট্যাক্সি',
        titleEn: 'Pet Taxi',
        subtitleBn: 'ক্লিনিক বা বাসায় নিরাপদ যাতায়াত',
        subtitleEn: 'Safe pet transport to clinics',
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
      src: '/images/rescue-volunteers.webp',
      width: 1200,
      height: 900,
      altBn: 'উদ্ধারকৃত কুকুরের চিকিৎসায় একসাথে কাজ করছেন পশু চিকিৎসক ও স্বেচ্ছাসেবকেরা',
      altEn: 'Vet and volunteers caring for a rescued dog during a check-up',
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
      {
        id: 'lost-found',
        href: '/rescue/lost-found',
        icon: MapPin,
        titleBn: 'হারানো ও পাওয়া',
        titleEn: 'Lost & Found',
        subtitleBn: 'হারানো পোষা প্রাণী খুঁজুন বা জানান',
        subtitleEn: 'Report or find lost pets nearby',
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
      src: '/images/animal-shop.webp',
      width: 1200,
      height: 900,
      altBn: 'পশুপাখির দোকানে সাজানো খাবার, খাঁচা, খেলনা ও যত্নের সামগ্রী',
      altEn: 'Animal supply shop filled with pet food, cages, toys, and care products',
    },
    heroIcon: ShoppingBag,
    items: [
      {
        id: 'pet-shop',
        href: '/shop',
        icon: ShoppingBag,
        titleBn: 'প্রাণোরা শপ',
        titleEn: 'Pranora Shop',
        subtitleBn: 'খাবার, ওষুধ ও এক্সেসরিজ',
        subtitleEn: 'Food, medicine & accessories',
      },
    ],
  },
];

export function ServicesSection() {
  const { t, locale, isBangla } = useLocale();
  const { isAuthenticated } = useSession();
  const listRef = useRef<HTMLDivElement>(null);
  useServiceStack(listRef);
  const { feature_flags: flags } = useAppSettings('home');
  const groups = SERVICE_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => isPageOpen(item.href, flags)),
  }));

  return (
    <section
      id="all-services"
      aria-labelledby="all-services-heading"
      className="scroll-mt-28 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-stroke-subtle bg-app-card text-xs font-medium text-content-secondary">
            <span className="w-1.5 h-1.5 rounded-full bg-accent" aria-hidden="true" />
            <BiText bn="সকল সেবা" en="All Services" />
          </span>
          <h2 id="all-services-heading" className="section-title text-content-primary">
            <BiText block bn="এক প্ল্যাটফর্মে প্রাণীর সম্পূর্ণ যত্ন" en="Complete care in one place" />
          </h2>
          {!isAuthenticated && <LockedNote />}
        </div>

        {isAuthenticated && (
          <Link
            href={`/${locale}/services`}
            className="group inline-flex items-center gap-1.5 self-start sm:self-auto px-4 py-2 rounded-full border border-stroke-medium bg-app-card hover:bg-app-elevated text-xs font-semibold text-content-primary transition-colors"
          >
            <span><BiText bn="সব সেবা দেখুন" en="Explore all services" /></span>
            <ArrowUpRight className="w-3.5 h-3.5 arrow-nudge" aria-hidden="true" />
          </Link>
        )}
      </div>

      {/* Checkerboard cards: on wide screens each one pins and the next slides over it */}
      <div ref={listRef} className="space-y-3">
        {groups.map((group, rowIndex) => {
          const isEvenRow = rowIndex % 2 === 0;
          const HeroIcon = group.heroIcon;

          const photoCard = (
            <div
              className={`svc-photo group relative aspect-[4/3] min-h-[260px] md:min-h-[340px] w-full rounded-[16px] border border-stroke-subtle bg-app-elevated overflow-hidden flex flex-col justify-between p-5 sm:p-6 order-1 ${
                isEvenRow ? 'svc-from-left md:order-1' : 'svc-from-right md:order-2'
              }`}
            >
              <div className="svc-zoom absolute inset-0">
                <Image
                  src={group.image.src}
                  alt={isBangla ? group.image.altBn : group.image.altEn}
                  width={group.image.width}
                  height={group.image.height}
                  loading="lazy"
                  sizes="(max-width: 768px) 100vw, 620px"
                  className="w-full h-full object-cover img-hover-zoom"
                />
              </div>

              {/* Soft dark top & bottom gradients so overlay chip, icon & count stay readable */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65 pointer-events-none"
              />

              <div className="relative z-10 flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                  <BiText bn={group.headingBn} en={group.headingEn} />
                </span>
                <span className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-md border border-white/15 flex items-center justify-center text-green-300">
                  <HeroIcon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>

              <div className="relative z-10 flex items-center justify-between text-xs font-medium text-white/90">
                <span>
                  <BiText
                    block
                    bn={`${formatNumber(group.items.length, 'bn')} টি সেবা`}
                    en={`${formatNumber(group.items.length, 'en')} services`}
                  />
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

              <div className="svc-pop relative z-10 space-y-2 max-w-md">
                <h3 className="text-2xl sm:text-[28px] font-medium text-content-primary">
                  <BiText block bn={group.headingBn} en={group.headingEn} />
                </h3>
                <p className="text-sm text-content-secondary leading-relaxed">
                  <BiText block bn={group.descriptionBn} en={group.descriptionEn} />
                </p>
              </div>

              {isAuthenticated ? (
                <>
                  {/* Linked chips for every service in this category */}
                  <div className="relative z-10 flex flex-wrap items-center justify-center gap-2 max-w-lg">
                    {group.items.map((item, itemIndex) => {
                      const Icon = item.icon;
                      const isUrgent = item.badgeTone === 'urgent';
                      const isNew = item.badgeTone === 'new';

                      return (
                        <Link
                          key={item.id}
                          href={`/${locale}${item.href}`}
                          title={isBangla ? item.subtitleBn : item.subtitleEn}
                          style={{ '--i': itemIndex + 1 } as React.CSSProperties}
                          className={`svc-pop inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border ${
                            isUrgent
                              ? 'bg-emergency-600/15 border-emergency-600/45 text-danger hover:bg-emergency-600/25 font-semibold'
                              : isNew
                                ? 'bg-accent/15 border-accent/45 text-accent hover:bg-accent/25 font-semibold'
                                : 'bg-app-elevated/70 border-stroke-subtle text-content-primary hover:border-stroke-medium hover:bg-app-elevated'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <BiText bn={item.titleBn} en={item.titleEn} />
                          {item.badgeBn && (
                            <span
                              className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] leading-none font-semibold ${
                                isUrgent ? 'bg-emergency-600 text-white' : 'bg-green-300 text-green-ink'
                              }`}
                            >
                              <BiText bn={item.badgeBn} en={item.badgeEn ?? item.badgeBn} />
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>

                  <Link
                    href={`/${locale}${group.primaryHref}`}
                    style={{ '--i': group.items.length + 1 } as React.CSSProperties}
                    className="svc-pop group relative z-10 inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-stroke-medium bg-app-elevated/50 hover:bg-btn-primary hover:text-btn-primary-text text-xs font-semibold text-content-primary"
                  >
                    <span><BiText bn="আরও দেখুন" en="Explore more" /></span>
                    <ArrowUpRight className="w-3.5 h-3.5 arrow-nudge" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <>
                  <ul className="relative z-10 grid w-full grid-cols-1 lg:grid-cols-2 gap-x-6 gap-y-4 text-left">
                    {group.items.map((item, itemIndex) => {
                      const Icon = item.icon;
                      const info = SERVICE_INFO[item.id];
                      return (
                        <li
                          key={item.id}
                          style={{ '--i': itemIndex + 1 } as React.CSSProperties}
                          className="svc-pop flex items-start gap-3"
                        >
                          <span className="w-9 h-9 shrink-0 rounded-full bg-app-tinted text-accent flex items-center justify-center">
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <h4 className="text-sm font-semibold text-content-primary">
                              <BiText block bn={item.titleBn} en={item.titleEn} />
                            </h4>
                            <p className="text-[13px] text-content-secondary leading-relaxed">
                              <BiText block bn={info?.bn ?? item.subtitleBn} en={info?.en ?? item.subtitleEn} />
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="relative z-10">
                    {isPublicPath(group.primaryHref) ? (
                      <div className="space-y-3">
                        <p className="text-sm text-content-secondary">{t('services:shop.guest.noAccount')}</p>
                        <Link
                          href={`/${locale}${group.primaryHref}`}
                          className="inline-flex min-h-[48px] items-center rounded-full bg-btn-primary px-5 text-sm font-semibold text-btn-primary-text transition-opacity hover:opacity-90"
                        >
                          {t('services:shop.guest.open')}
                        </Link>
                      </div>
                    ) : (
                      <JoinButtons next={`/${locale}${group.primaryHref}`} />
                    )}
                  </div>
                </>
              )}
            </div>
          );

          return (
            <React.Fragment key={group.id}>
              <div className="svc-slot" aria-hidden="true" />
              <div className="svc-card" style={{ '--n': rowIndex } as React.CSSProperties}>
                <div className="svc-body grid grid-cols-1 md:grid-cols-2 gap-3 rounded-[20px] bg-app-bg">
                  {photoCard}
                  {textCard}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </section>
  );
}
