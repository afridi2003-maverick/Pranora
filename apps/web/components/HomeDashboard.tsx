'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useLocale } from '@pranora/i18n';
import { ArrowUpRight, Sparkles, HeartHandshake, Siren, CalendarCheck, FileText } from '@pranora/ui';
import { ServicesSection } from './ServicesSection';
import { ScrollStatement } from './ScrollStatement';
import { AeoFaqSection } from './AeoFaqSection';
import { AppDownloadBanner } from './AppDownloadBanner';
import { Footer } from './Footer';
import { useSession } from '../hooks/useSession';

const HERO_MEDIA = {
  // Swap image files in apps/web/public/images/ anytime without touching JSX
  hero: {
    src: '/images/hero-bg.webp',
    width: 1920,
    height: 1080,
    altBn: 'ঢাকার সবুজ ছাদবাগানে পোষা কুকুর ও বিড়ালের সাথে হাস্যোজ্জ্বল বাংলাদেশি পরিবার',
    altEn: 'Smiling Bangladeshi family playing with a pet dog and cat in a lush Dhaka garden',
  },
  aiVetCard: {
    src: '/images/ai-vet-card.webp',
    width: 600,
    height: 400,
    altBn: 'ঘরের স্বাভাবিক আলোয় পোষা বিড়ালের পাশে স্মার্টফোনে পরামর্শ নিচ্ছেন অভিভাবক',
    altEn: 'Pet parent holding a smartphone at home with a calm cat in the background',
  },
} as const;

export function HomeDashboard() {
  const { locale, isBangla } = useLocale();
  const { isAuthenticated, profile, user } = useSession();

  const partnerEcosystem = [
    'DLS Vet Network',
    'BVC Verified',
    'SSLCommerz',
    'Supabase',
    'Pranora Care',
  ];

  return (
    <div className="w-full">
      {/* ── A. HERO (Full-bleed cinematic photo in rounded 20px frame, 12px margin, min-h-[90vh]) ── */}
      <div className="p-3">
        <section
          aria-label={isBangla ? 'প্রাণোরা হিরো' : 'Pranora Hero'}
          className="relative min-h-[90vh] w-full rounded-[20px] overflow-hidden bg-green-ink flex flex-col justify-between"
        >
          {/* Background Photo */}
          <Image
            src={HERO_MEDIA.hero.src}
            alt={isBangla ? HERO_MEDIA.hero.altBn : HERO_MEDIA.hero.altEn}
            width={HERO_MEDIA.hero.width}
            height={HERO_MEDIA.hero.height}
            priority
            loading="eager"
            fetchPriority="high"
            sizes="100vw"
            className="absolute inset-0 w-full h-full object-cover object-right"
          />

          {/* Top subtle scrim for navbar readability & bottom gradient fading into page bg */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/25 to-transparent pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(to top, var(--bg-app) 0%, rgba(16, 20, 15, 0.72) 34%, rgba(16, 20, 15, 0.15) 68%, transparent 100%)',
            }}
          />

          {/* Hero Inner Content */}
          <div className="relative z-10 max-w-[1280px] w-full min-w-0 mx-auto flex-1 flex flex-col justify-between px-4 sm:px-8 lg:px-10 pt-24 sm:pt-28 pb-8 sm:pb-10 gap-8 sm:gap-10">
            {/* Top Left: Glass Chip + Headline */}
            <div className="max-w-4xl min-w-0 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-medium text-white/95">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-300" aria-hidden="true" />
                  {isBangla ? 'পেট কেয়ার বাংলাদেশ' : 'Pet Care Bangladesh'}
                </span>

                {isAuthenticated && (
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-green-300/20 backdrop-blur-md border border-green-300/35 text-xs font-medium text-white">
                    {isBangla
                      ? `স্বাগতম, ${profile?.full_name || user?.phone || 'অভিভাবক'}`
                      : `Welcome, ${profile?.full_name || user?.phone || 'Pet Parent'}`}
                  </span>
                )}
              </div>

              <h1 className="hero-title text-white tracking-tight">
                {isBangla ? (
                  <>
                    স্মার্ট পেট কেয়ার
                    <br />
                    বাংলাদেশের পোষা প্রাণীদের জন্য
                  </>
                ) : (
                  <>
                    Smart Pet Care
                    <br />
                    For Pets in Bangladesh
                  </>
                )}
              </h1>
            </div>

            {/* Bottom Row: Left Glass AI Vet Card + Right Paragraph & Pill CTAs */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 lg:gap-10">
              {/* Bottom Left: Small Glass AI Vet Card */}
              <Link
                href={`/${locale}/assistant`}
                className="group w-full sm:w-[272px] rounded-[16px] bg-black/40 hover:bg-black/55 backdrop-blur-xl border border-white/15 p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <div className="relative h-28 w-full rounded-[12px] overflow-hidden mb-3 bg-app-elevated">
                  <Image
                    src={HERO_MEDIA.aiVetCard.src}
                    alt={isBangla ? HERO_MEDIA.aiVetCard.altBn : HERO_MEDIA.aiVetCard.altEn}
                    width={HERO_MEDIA.aiVetCard.width}
                    height={HERO_MEDIA.aiVetCard.height}
                    loading="eager"
                    sizes="272px"
                    className="w-full h-full object-cover img-hover-zoom"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent"
                  />
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white">
                    <Sparkles className="w-3 h-3 text-green-300" aria-hidden="true" />
                    <span>{isBangla ? '২৪/৭ সহায়ক' : '24/7 Assistant'}</span>
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 px-1">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {isBangla ? 'AI ভেট সহায়ক' : 'AI Vet Assistant'}
                    </p>
                    <p className="text-xs text-white/70">
                      {isBangla ? 'তাৎক্ষণিক প্রাথমিক পরামর্শ' : 'Instant primary care guidance'}
                    </p>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0">
                    <ArrowUpRight className="w-4 h-4 arrow-nudge" aria-hidden="true" />
                  </span>
                </div>
              </Link>

              {/* Bottom Right: Hero Paragraph + White Pill + Ghost Pill */}
              <div className="max-w-md space-y-5 lg:text-left">
                <p className="text-sm sm:text-[15px] text-white/85 leading-relaxed">
                  {isBangla
                    ? 'প্রাণোরা আপনাকে যাচাইকৃত পশু চিকিৎসক, তাৎক্ষণিক AI পরামর্শ, জরুরি উদ্ধার এবং মানবিক দত্তকের সাথে যুক্ত করে — কোনো ঝামেলা ছাড়াই।'
                    : 'Pranora connects you with BVC-verified vets, real-time AI care guidance, urgent rescue, and trusted adoptions — all in one place.'}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/${locale}/clinics`}
                    className="group inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-green-ink hover:bg-white/90 text-sm font-semibold transition-colors"
                  >
                    <span>{isBangla ? 'ভেট খুঁজুন' : 'Find a Vet'}</span>
                    <ArrowUpRight className="w-4 h-4 arrow-nudge" aria-hidden="true" />
                  </Link>

                  <Link
                    href={`/${locale}/services`}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-white/25 bg-white/10 hover:bg-white/15 backdrop-blur-md text-white text-sm font-semibold transition-colors"
                  >
                    <span>{isBangla ? 'সেবাসমূহ দেখুন' : 'Explore Services'}</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* ── B. TRUST STRIP (Quiet muted row, real integrations only, no emojis) ── */}
      <section
        aria-label={isBangla ? 'প্ল্যাটফর্ম ইকোসিস্টেম' : 'Platform Ecosystem'}
        className="border-y border-stroke-subtle py-6"
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-center sm:justify-between gap-x-8 gap-y-3">
          <span className="text-xs font-medium text-content-secondary">
            {isBangla ? 'বিশ্বস্ত ইকোসিস্টেম' : 'Trusted Ecosystem'}
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
            {partnerEcosystem.map((name) => (
              <span
                key={name}
                className="text-xs sm:text-sm font-medium tracking-wide text-content-secondary hover:text-content-primary transition-colors"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── C. STATEMENT (Centered mission sentence, scroll-driven word reveal) ── */}
      <section
        aria-label={isBangla ? 'প্রাণোরার লক্ষ্য' : 'Pranora Mission'}
        className="py-16 lg:py-[120px]"
      >
        <ScrollStatement
          text={
            isBangla
              ? 'প্রাণোরা যাচাইকৃত পশু চিকিৎসক, তাৎক্ষণিক এআই পরামর্শ, জরুরি উদ্ধার এবং মানবিক দত্তকের মাধ্যমে বাংলাদেশের প্রতিটি পোষা প্রাণীর জন্য নিরাপদ ও নির্ভরযোগ্য যত্ন নিশ্চিত করে।'
              : 'Pranora brings together verified veterinarians, instant AI guidance, urgent rescue, and humane adoption to ensure safe, reliable care for every pet in Bangladesh.'
          }
        />
      </section>

      {/* ── D. FEATURE DUO (60/40: Left Adoption Photo Card, Right Red-Accented Rescue Card) ── */}
      <section
        aria-label={isBangla ? 'দত্তক ও জরুরি উদ্ধার' : 'Adoption and Emergency Rescue'}
        className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pb-16 lg:pb-[120px]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* Left (~60%): Adoption Photo Card */}
          <Link
            href={`/${locale}/adoption`}
            data-missing-image="/images/adoption-duo.webp"
            className="group lg:col-span-7 relative min-h-[340px] sm:min-h-[380px] rounded-[20px] border border-stroke-subtle bg-app-card overflow-hidden p-6 sm:p-8 flex flex-col justify-between transition-colors hover:border-stroke-medium"
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-accent/15 via-transparent to-app-elevated/90 img-hover-zoom"
            />

            <div className="relative z-10 flex items-center justify-between">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-app-bg/75 backdrop-blur-md border border-stroke-subtle text-xs font-medium text-content-primary">
                <HeartHandshake className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span>{isBangla ? 'দত্তক পোর্টাল' : 'Adoption Portal'}</span>
              </span>
              <span className="w-9 h-9 rounded-full bg-app-bg/75 border border-stroke-subtle flex items-center justify-center text-content-primary">
                <ArrowUpRight className="w-4 h-4 arrow-nudge" aria-hidden="true" />
              </span>
            </div>

            <div className="relative z-10 py-6 flex flex-col items-center justify-center text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-app-elevated border border-stroke-subtle flex items-center justify-center text-accent/80">
                <HeartHandshake className="w-7 h-7" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <p className="text-xs text-content-secondary font-mono">
                {isBangla
                  ? 'ছবি প্রয়োজন: adoption-duo.webp (৪:৩)'
                  : 'Image slot: adoption-duo.webp (4:3)'}
              </p>
            </div>

            <div className="relative z-10 max-w-lg space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-medium text-content-primary">
                {isBangla
                  ? 'যাচাইকৃত উদ্ধারকৃত প্রাণীকে দিন নতুন ঘর'
                  : 'Give a verified rescued pet a loving home'}
              </h2>
              <p className="text-sm text-content-secondary">
                {isBangla
                  ? 'শেল্টার ও উদ্ধারকারীদের যাচাইকৃত প্রোফাইল দেখে নিরাপদভাবে দত্তক নিন।'
                  : 'Browse health-checked profiles from verified shelters and rescuers.'}
              </p>
            </div>
          </Link>

          {/* Right (~40%): Emergency Rescue Card (replaces unverified testimonial slot) */}
          <div className="lg:col-span-5 rounded-[20px] border border-emergency-600/30 bg-app-card p-6 sm:p-8 flex flex-col justify-between gap-6 relative overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-emergency-600/10 blur-2xl pointer-events-none"
            />

            <div className="relative z-10 space-y-4">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emergency-600/15 border border-emergency-600/35 text-xs font-semibold text-danger">
                <Siren className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBangla ? 'জরুরি উদ্ধার' : 'Emergency Rescue'}</span>
              </span>

              <h2 className="text-2xl sm:text-[28px] font-medium text-content-primary leading-snug">
                {isBangla
                  ? 'রাস্তায় আহত প্রাণী দেখেছেন?'
                  : 'Spotted an injured animal on the street?'}
              </h2>

              <p className="text-sm text-content-secondary leading-relaxed">
                {isBangla
                  ? 'দ্রুত ছবি ও লোকেশনসহ উদ্ধার রিপোর্ট পাঠান, যাতে কাছের স্বেচ্ছাসেবক ও শেল্টার টিম দ্রুত সাড়া দিতে পারে।'
                  : 'Send a quick rescue report with photo and location so nearby volunteers and shelters can respond quickly.'}
              </p>
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={`/${locale}/rescue/report`}
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emergency-600 hover:bg-emergency-700 text-white text-sm font-semibold transition-colors"
              >
                <span>{isBangla ? 'উদ্ধার রিপোর্ট' : 'Report Rescue'}</span>
                <ArrowUpRight className="w-4 h-4 arrow-nudge" aria-hidden="true" />
              </Link>

              <Link
                href={`/${locale}/emergency`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-stroke-medium bg-app-elevated/60 hover:bg-app-elevated text-xs font-semibold text-content-primary transition-colors"
              >
                <span>{isBangla ? '২৪/৭ জরুরি' : '24/7 SOS'}</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── E. SERVICES BENTO ("সকল সেবা") ── */}
      <main className="pb-16 lg:pb-[120px] space-y-16 lg:space-y-[120px]">
        <ServicesSection />

        {/* Existing Bookings & Medical History Section (Restyled in Agroverde Token System) */}
        <section
          aria-label={isBangla ? 'আমার বুকিং ও মেডিকেল রেকর্ড' : 'My Bookings & Medical History'}
          className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="rounded-[20px] border border-stroke-subtle bg-app-card p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-app-tinted text-accent text-xs font-semibold">
                <CalendarCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBangla ? 'ম্যানেজমেন্ট ও বুকিং' : 'Bookings & Records'}</span>
              </span>
              <h3 className="text-xl sm:text-2xl font-medium text-content-primary">
                {isBangla ? 'আমার বুকিং ও মেডিকেল রেকর্ড' : 'My Bookings & Medical History'}
              </h3>
              <p className="text-sm text-content-secondary">
                {isBangla
                  ? 'আপনার আসন্ন ভেট অ্যাপয়েন্টমেন্ট, প্রেসক্রিপশন এবং পূর্ববর্তী ভিজিট নোট দেখুন।'
                  : 'View your upcoming vet appointments, prescriptions, and past clinical visit notes.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={`/${locale}/bookings`}
                className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-btn-primary text-btn-primary-text text-sm font-semibold hover:opacity-90 transition-opacity"
              >
                <span>{isBangla ? 'আমার বুকিং' : 'My Bookings'}</span>
                <ArrowUpRight className="w-4 h-4 arrow-nudge" aria-hidden="true" />
              </Link>
              <Link
                href={`/${locale}/medical`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-stroke-medium bg-app-elevated/60 hover:bg-app-elevated text-sm font-semibold text-content-primary transition-colors"
              >
                <FileText className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>{isBangla ? 'মেডিকেল রেকর্ড' : 'Medical History'}</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ── AEO / GEO Quick Answers & FAQ ── */}
        <AeoFaqSection />
      </main>

      {/* ── ADMIN-CONTROLLED APP DOWNLOAD BANNER (ABOVE FOOTER) ── */}
      <AppDownloadBanner />

      {/* ── F. FOOTER ── */}
      <Footer />
    </div>
  );
}
