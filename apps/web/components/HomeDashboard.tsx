'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, PromoBanner } from '@pranora/ui';
import { ServicesSection } from './ServicesSection';
import { useSession } from '../hooks/useSession';

export function HomeDashboard() {
  const router = useRouter();
  const { locale, isBangla } = useLocale();
  const { isAuthenticated, profile, user } = useSession();

  const partnerEcosystem = [
    { icon: '🏥', name: 'DLS Vet Network' },
    { icon: '🛡️', name: 'BVC Verified' },
    { icon: '🚑', name: 'Dhaka Rescue' },
    { icon: '💳', name: 'SSLCommerz' },
    { icon: '🐾', name: 'Pranora Care' },
  ];

  return (
    <div className="w-full">
      {/* ── Hero Section (Matched Split Editorial Layout with Pranora Green Palette) ── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-green-50/90 via-green-50/40 to-white dark:from-green-950/50 dark:via-neutral-950 dark:to-neutral-950 border-b border-stroke-subtle">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Column: Headline, Subtitle, Dual Pill CTAs, 3 Trust Bullets */}
            <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
              {isAuthenticated && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-green-100/80 dark:bg-green-900/50 text-green-800 dark:text-lime-400 text-xs font-semibold">
                  <span>🇧🇩</span>
                  <span>
                    {isBangla
                      ? `স্বাগতম, ${profile?.full_name || user?.phone || 'অভিভাবক'}`
                      : `Welcome back, ${profile?.full_name || user?.phone || 'Pet Parent'}`}
                  </span>
                </div>
              )}

              <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight text-content-primary leading-[1.12]">
                <span className="bg-gradient-to-r from-green-600 via-green-500 to-green-700 bg-clip-text text-transparent">
                  {isBangla ? 'স্মার্ট পেট কেয়ার' : 'Smart Pet Care'}
                </span>
                <br />
                <span>
                  {isBangla ? 'বাংলাদেশের পোষা প্রাণীদের জন্য' : 'for real-time pet health'}
                </span>
              </h1>

              <p className="text-sm sm:text-base text-content-secondary max-w-lg mx-auto lg:mx-0 leading-relaxed">
                {isBangla
                  ? 'প্রাণোরা আপনাকে যাচাইকৃত পশু চিকিৎসক, তাৎক্ষণিক AI পরামর্শ, জরুরি উদ্ধার এবং মানবিক দত্তকের সাথে যুক্ত করে — কোনো ঝামেলা ছাড়াই।'
                  : 'Pranora connects you with BVC-verified vets, real-time AI care guidance, urgent rescue, and trusted adoptions — all in one place.'}
              </p>

              {/* Pill CTAs */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/clinics`)}
                  className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white text-sm font-semibold shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full border border-white/40 flex items-center justify-center text-xs">
                    →
                  </span>
                  <span>{isBangla ? 'ফ্রি শুরু করুন · ভেট খুঁজুন' : 'Find a Vet Free'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => router.push(`/${locale}/services`)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-stroke-medium bg-white dark:bg-app-card hover:bg-green-50/70 dark:hover:bg-green-900/20 text-content-primary text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span>{isBangla ? 'সেবাসমূহ দেখুন' : 'Explore Services'}</span>
                </button>
              </div>

              {/* 3 Compact Bullet Highlights */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs text-content-secondary pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
                  {isBangla ? 'BVC যাচাইকৃত ভেট' : 'BVC-verified vets'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
                  {isBangla ? 'বাংলা ও ইংরেজি' : 'Bangla & English'}
                </span>
                <Link
                  href={`/${locale}/emergency`}
                  className="inline-flex items-center gap-1.5 text-emergency-600 dark:text-red-400 font-semibold hover:underline"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emergency-600" />
                  {isBangla ? '২৪/৭ জরুরি SOS' : '24/7 Emergency SOS'}
                </Link>
              </div>
            </div>

            {/* Right Column: Floating Phone Mockup + 4 Surrounding Care Cards */}
            <div className="lg:col-span-6 relative flex items-center justify-center py-6">
              {/* Subtle connecting rings on desktop */}
              <div
                aria-hidden="true"
                className="hidden sm:block absolute w-[360px] h-[360px] rounded-full border border-dashed border-green-300/70 dark:border-green-800/50 pointer-events-none"
              />

              {/* Top-Left Floating Card: Pet Parent */}
              <div className="hidden sm:flex flex-col gap-1.5 w-36 p-2.5 rounded-2xl bg-white dark:bg-app-card border border-stroke-subtle shadow-lg absolute left-2 lg:left-0 top-10 z-20">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-green-100 dark:bg-green-900/60 flex items-center justify-center text-base">
                    🐕
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-content-primary truncate">Milo</p>
                    <p className="text-[10px] text-content-secondary truncate">
                      {isBangla ? 'ধানমন্ডি' : 'Dhanmondi'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-lime-400">
                  ● {isBangla ? 'টিকা আপডেটেড' : 'Vaccines Up-to-date'}
                </span>
              </div>

              {/* Bottom-Left Floating Card: Verified Vet */}
              <div className="hidden sm:flex flex-col gap-1.5 w-36 p-2.5 rounded-2xl bg-white dark:bg-app-card border border-stroke-subtle shadow-lg absolute left-2 lg:left-0 bottom-12 z-20">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-green-600 text-white flex items-center justify-center text-base">
                    🩺
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-content-primary truncate">Dr. Nusrat</p>
                    <p className="text-[10px] text-content-secondary truncate">BVC #412</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-lime-400">
                  ✓ {isBangla ? 'অনলাইন আছে' : 'Available Now'}
                </span>
              </div>

              {/* Top-Right Floating Card: Rescue Team */}
              <div className="hidden sm:flex flex-col gap-1.5 w-36 p-2.5 rounded-2xl bg-white dark:bg-app-card border border-stroke-subtle shadow-lg absolute right-2 lg:right-0 top-14 z-20">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/60 flex items-center justify-center text-base">
                    🚑
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-content-primary truncate">
                      {isBangla ? 'উদ্ধার টিম' : 'Rescue Unit'}
                    </p>
                    <p className="text-[10px] text-content-secondary truncate">
                      {isBangla ? 'ঢাকা জোন' : 'Dhaka Zone'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emergency-600 dark:text-red-400">
                  ● {isBangla ? '১৫ মিনিট SLA' : '15-min SLA'}
                </span>
              </div>

              {/* Bottom-Right Floating Card: Adoption */}
              <div className="hidden sm:flex flex-col gap-1.5 w-36 p-2.5 rounded-2xl bg-white dark:bg-app-card border border-stroke-subtle shadow-lg absolute right-2 lg:right-0 bottom-10 z-20">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-green-100 dark:bg-green-900/60 flex items-center justify-center text-base">
                    🐈
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-content-primary truncate">Luna</p>
                    <p className="text-[10px] text-content-secondary truncate">
                      {isBangla ? 'দত্তক প্রস্তুত' : 'Ready to Adopt'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-lime-400">
                  🏡 {isBangla ? 'যাচাইকৃত শেল্টার' : 'Verified Shelter'}
                </span>
              </div>

              {/* Center Phone Mockup */}
              <div className="relative z-10 w-[268px] sm:w-[290px] rounded-[2rem] bg-white dark:bg-neutral-900 border border-stroke-subtle shadow-2xl overflow-visible">
                {/* Floating Rating Pill at Top-Right of Phone */}
                <div className="absolute -top-3 -right-3 z-30 bg-white dark:bg-neutral-800 border border-stroke-subtle rounded-xl px-2.5 py-1.5 shadow-md flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-green-600 text-white text-[10px] font-bold flex items-center justify-center">
                    P
                  </span>
                  <div className="leading-none">
                    <div className="text-[10px] font-bold text-green-600 dark:text-lime-400">
                      ★★★★★ <span className="text-content-primary">5.0/5.0</span>
                    </div>
                    <div className="text-[9px] text-content-secondary mt-0.5">
                      {isBangla ? '৬,০০০+ পেট অভিভাবক' : '6,000+ Pet Parents'}
                    </div>
                  </div>
                </div>

                {/* Phone Top Dark Header Panel */}
                <div className="bg-green-900 text-white p-4 rounded-t-[2rem] space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{isBangla ? 'AI ভেট ট্রায়াজ' : 'AI Vet Triage'}</span>
                    <span className="text-green-200">•••</span>
                  </div>
                  {/* Stylized Green Waveform / Vitals Bars */}
                  <div className="flex items-end justify-between gap-1 h-10 px-1" aria-hidden="true">
                    {[35, 60, 45, 85, 50, 95, 70, 40, 80, 55, 90, 65, 45, 75, 50, 60, 35].map(
                      (h, idx) => (
                        <span
                          key={idx}
                          className={`w-1 rounded-full ${
                            idx < 10 ? 'bg-green-300' : 'bg-white/25'
                          }`}
                          style={{ height: `${h}%` }}
                        />
                      )
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-green-200/80 font-mono">
                    <span>00:15</span>
                    <span>02:30</span>
                    <span className="text-white font-bold">05:39</span>
                    <span>06:15</span>
                  </div>
                </div>

                {/* Middle Status Row */}
                <div className="px-4 py-2.5 flex items-center justify-between border-b border-stroke-subtle text-[11px]">
                  <span className="font-mono font-semibold text-content-secondary">⏱ 00:05:39</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 dark:bg-green-900/40 text-green-700 dark:text-lime-400 font-semibold text-[10px]">
                    ✨ {isBangla ? 'বিশ্লেষণ চলছে...' : 'Analysing...'}
                  </span>
                </div>

                {/* Pop-Out Overlapping Advice Card (Signature Visual from Screenshot) */}
                <div className="-mx-4 my-2 px-3.5 py-3 rounded-2xl bg-white dark:bg-neutral-800 border border-stroke-subtle shadow-xl relative z-20">
                  <div className="flex items-start gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center text-sm shrink-0">
                      🩺
                    </span>
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded-full bg-green-700 text-white text-[9px] font-bold">
                          Dr. Tanvir
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-green-100 dark:bg-green-900/60 text-green-800 dark:text-lime-300 text-[9px] font-semibold">
                          05:45
                        </span>
                      </div>
                      <p className="text-xs font-medium text-content-primary leading-snug">
                        {isBangla
                          ? 'পানি পান করান এবং জ্বর থাকলে কাছের ক্লিনিকে সিরিয়াল বুক করুন।'
                          : 'Keep Milo hydrated and book a nearby vet slot if fever persists.'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Phone Lower Transcript & Center Action Button */}
                <div className="px-4 pt-1 pb-5 space-y-2 text-[11px] text-content-secondary">
                  <div>
                    <p className="font-semibold text-content-primary">
                      {isBangla ? 'ক্লিনিক পরামর্শ: ধাপ ২' : 'Care Plan · Step 2'}
                    </p>
                    <p className="leading-snug mt-0.5">
                      {isBangla
                        ? 'ধানমন্ডি ভেট কেয়ারে আজ বিকাল ৪:০০ টায় স্লট ফাঁকা আছে।'
                        : 'Dhanmondi Pet Care has an open slot today at 4:00 PM.'}
                    </p>
                  </div>
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => router.push(`/${locale}/assistant`)}
                      aria-label={isBangla ? 'AI ভেট সহায়ক খুলুন' : 'Open AI Vet Assistant'}
                      className="w-10 h-10 rounded-full bg-green-800 hover:bg-green-900 text-white flex items-center justify-center shadow-md transition-transform hover:scale-105 cursor-pointer"
                    >
                      🤖
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Announcement + Partner Ecosystem Strip */}
        <div className="bg-white dark:bg-neutral-950 border-t border-stroke-subtle py-5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-content-secondary">
              <span className="font-semibold text-content-primary">
                {isBangla
                  ? 'ডিজিটাল টিকা কার্ড ও ২৪/৭ জরুরি ক্লিনিক লোকেটর সম্পূর্ণ ফ্রি —'
                  : 'Free digital vaccine cards & 24/7 emergency clinic locator —'}
              </span>
              <Link
                href={`/${locale}/services`}
                className="inline-flex items-center gap-1 text-green-700 dark:text-lime-400 font-semibold hover:underline"
              >
                <span>→</span>
                <span>{isBangla ? 'সব সেবা দেখুন' : 'Explore all services'}</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 pt-1">
              {partnerEcosystem.map((partner) => (
                <div
                  key={partner.name}
                  className="inline-flex items-center gap-2 text-sm font-bold text-content-secondary/80 hover:text-content-primary transition-colors"
                >
                  <span>{partner.icon}</span>
                  <span>{partner.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Below the Fold: Redesigned Grouped Services Section & Rescue/Bookings Shortcuts ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        <ServicesSection />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <PromoBanner
            tag={isBangla ? 'উদ্ধার ও সহায়তা' : 'Rescue & Help'}
            title={isBangla ? 'রাস্তায় আহত প্রাণী দেখেছেন?' : 'Spotted an injured stray animal?'}
            description={
              isBangla
                ? 'দ্রুত ছবি ও লোকেশনসহ উদ্ধার রিপোর্ট পাঠান, কাছের স্বেচ্ছাসেবক ও শেল্টার টিম সাড়া দেবে।'
                : 'Submit a quick rescue report with photo & location to alert nearby rescuers and shelters.'
            }
            ctaText={isBangla ? 'রিপোর্ট করুন' : 'Report Rescue'}
            onCtaClick={() => router.push(`/${locale}/rescue/report`)}
          />
          <Card className="p-5 flex flex-col justify-between gap-4 border border-stroke-subtle bg-app-card">
            <div className="space-y-1.5">
              <span className="inline-block text-xs font-semibold px-2.5 py-0.5 rounded-pill bg-green-50 dark:bg-green-900/40 text-green-700 dark:text-lime-400">
                {isBangla ? 'ম্যানেজমেন্ট ও বুকিং' : 'Bookings & Records'}
              </span>
              <h3 className="text-lg font-bold text-content-primary">
                {isBangla ? 'আমার বুকিং ও মেডিকেল রেকর্ড' : 'My Bookings & Medical History'}
              </h3>
              <p className="text-sm text-content-secondary">
                {isBangla
                  ? 'আপনার আসন্ন ভেট অ্যাপয়েন্টমেন্ট, প্রেসক্রিপশন এবং পূর্ববর্তী ভিজিট নোট দেখুন।'
                  : 'View your upcoming vet appointments, prescriptions, and past clinical visit notes.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => router.push(`/${locale}/bookings`)}
              >
                {isBangla ? 'আমার বুকিং' : 'My Bookings'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push(`/${locale}/medical`)}
              >
                {isBangla ? 'মেডিকেল রেকর্ড' : 'Medical History'}
              </Button>
            </div>
          </Card>
        </section>
      </main>
    </div>
  );
}
