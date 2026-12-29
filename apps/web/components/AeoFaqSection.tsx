'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { ArrowUpRight, Sparkles } from '@pranora/ui';
import { PRANORA_CORE_FAQS, buildFaqJsonLd } from '../lib/seo';

export function AeoFaqSection() {
  const { locale, isBangla } = useLocale();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const faqJsonLd = buildFaqJsonLd(isBangla ? 'bn' : 'en', PRANORA_CORE_FAQS);

  const quickAnswers = [
    {
      titleBn: 'খামারি ও পোল্ট্রি টিকা',
      titleEn: 'Khamari & Poultry Vaccines',
      summaryBn: 'গরু-ছাগলের FMD, BQ, HS ও মুরগির রানীক্ষেত-গামবোরো DLS সিডিউল এবং ভেট ভিজিট।',
      summaryEn: 'DLS-aligned FMD, BQ, HS, Ranikhet & Gumboro schedules plus farm vet dispatch.',
      href: `/${locale}/services/livestock`,
    },
    {
      titleBn: 'পোষ্য টিকা ও জরুরি ভেট',
      titleEn: 'Pet Vaccines & 24/7 Vet',
      summaryBn: '৬–৮ সপ্তাহে FVRCP/DHPPi শুরু, ১২–১৬ সপ্তাহে Rabies এবং ২৪/৭ জরুরি ক্লিনিক ম্যাপ।',
      summaryEn: 'FVRCP/DHPPi at 6–8 wks, Rabies at 12–16 wks, and 24/7 emergency clinic locator.',
      href: `/${locale}/vaccination`,
    },
    {
      titleBn: 'প্রাণোরা শপ ও খাদ্য ডেলিভারি',
      titleEn: 'Pranora Shop & Pet Food',
      summaryBn: 'ক্যাট/ডগ ফুড, লিটার ও আনুষঙ্গিক — bKash, Nagad ও ক্যাশ অন ডেলিভারিতে অর্ডার।',
      summaryEn: 'Authentic cat/dog food, litter & gear with SSLCommerz (bKash/Nagad) and COD.',
      href: `/${locale}/shop`,
    },
  ];

  return (
    <section
      id="faq"
      aria-label={isBangla ? 'সাধারণ প্রশ্নোত্তর ও গাইড' : 'Care Guidelines & FAQ'}
      className="scroll-mt-28 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <div className="space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-app-tinted text-accent text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBangla ? 'দ্রুত উত্তর ও গাইড' : 'Quick Answers & Care Guide'}</span>
            </span>
            <h2 className="section-title text-content-primary">
              {isBangla
                ? 'খামারি, ভেট ও পোষ্য যত্নের সাধারণ প্রশ্নোত্তর'
                : 'Frequently Asked Questions — Khamari, Vet & Pet Care'}
            </h2>
          </div>
          <Link
            href={`/${locale}/tips`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline shrink-0"
          >
            <span>{isBangla ? 'সকল কেয়ার গাইড দেখুন' : 'Browse all care guides'}</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Scannable AEO Answer Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {quickAnswers.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group rounded-[16px] border border-stroke-subtle bg-app-card p-5 hover:border-accent/50 transition-colors flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <h3 className="text-base font-semibold text-content-primary group-hover:text-accent transition-colors">
                  {isBangla ? card.titleBn : card.titleEn}
                </h3>
                <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                  {isBangla ? card.summaryBn : card.summaryEn}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                <span>{isBangla ? 'বিস্তারিত দেখুন' : 'Explore'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>

        {/* Expandable FAQPage Accordion */}
        <div className="rounded-[20px] border border-stroke-subtle bg-app-card divide-y divide-stroke-subtle overflow-hidden">
          {PRANORA_CORE_FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={faq.category} className="p-5 sm:px-6">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <h3 className="text-sm sm:text-base font-semibold text-content-primary">
                    {isBangla ? faq.questionBn : faq.questionEn}
                  </h3>
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`w-4 h-4 shrink-0 text-content-secondary transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-accent' : ''
                    }`}
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {isOpen && (
                  <p className="mt-3 text-xs sm:text-sm text-content-secondary leading-relaxed">
                    {isBangla ? faq.answerBn : faq.answerEn}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
