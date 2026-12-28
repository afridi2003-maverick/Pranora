'use client';

import React, { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { AdoptionList } from '../../../features/adoption';
import { Button, PawPrint, Plus, ClipboardList, Heart, Target, Handshake } from '@pranora/ui';
import type { AdoptionListingRow } from '@pranora/api';

function LinkedAdoptionList({ onApply }: { onApply: (listing: AdoptionListingRow) => void }) {
  return <AdoptionList onApply={onApply} openId={useSearchParams().get('listingId')} />;
}

export default function AdoptionPublicPage() {
  const { locale, isBangla } = useLocale();
  const router = useRouter();

  const handleApply = (listing: AdoptionListingRow) => {
    // Navigate directly to the one-page application form (ADP-3)
    router.push(`/${locale}/adoption/apply/${listing.id}`);
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* Hero Banner */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-app-tinted text-primary border border-stroke-medium text-xs font-semibold mb-3">
            <PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'পাবলিক দত্তক পোর্টাল' : 'Public Adoption Portal'}
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-content-primary mb-2">
            {isBangla ? 'দত্তক নিন, একটি জীবন ভালোবাসায় ভরিয়ে তুলুন' : 'Adopt, Save a Life'}
          </h1>
          <p className="text-sm sm:text-base text-content-secondary max-w-2xl mx-auto">
            {isBangla
              ? 'শেল্টার ও উদ্ধারকারীদের যত্নশীল আশ্রয়ে থাকা প্রাণীদের প্রোফাইল ব্রাউজ করুন। কোনো লগইন ছাড়াই সকল তথ্য দেখুন।'
              : 'Browse profiles of rescued pets lovingly sheltered across Bangladesh. Freely explore without logging in.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="primary"
              size="sm"
              onClick={() => router.push(`/${locale}/adoption/create`)}
            >
              <Plus className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'পোষা প্রাণী তালিকাভুক্ত করুন' : 'List Pet for Adoption'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push(`/${locale}/adoption/applications`)}
            >
              <ClipboardList className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'আমার আবেদন ট্র্যাকার' : 'My Applications'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push(`/${locale}/adoption/saved`)}
            >
              <Heart className="inline-block h-[1em] w-[1em] align-[-0.125em] fill-current" aria-hidden="true" /> {isBangla ? 'সংরক্ষিত তালিকা' : 'Saved Pets'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.push(`/${locale}/adoption/matches`)}
            >
              <Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /> {isBangla ? 'স্মার্ট ম্যাচিং' : 'Smart Matching'}
            </Button>
          </div>
        </div>

        {/* Human Review Guarantee Banner */}
        <div className="mb-8 p-4 rounded-xl border border-primary/20 bg-primary/5 flex items-start gap-3">
          <span className="text-2xl flex-shrink-0"><Handshake className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <div>
            <h2 className="text-xs sm:text-sm font-bold text-content-primary">
              {isBangla ? '১০০% মানবিক যাচাই ও সুরক্ষা' : '100% Human Reviewed & Safe'}
            </h2>
            <p className="text-xs text-content-secondary mt-0.5 leading-relaxed">
              {isBangla
                ? 'প্রাণীর সুরক্ষা ও কল্যাণে প্রতিটি দত্তক আবেদন মানুষের হাত দিয়েই যাচাই অনুমোদিত হয় (কোনো এআই বা স্বয়ংক্রিয় সিদ্ধান্ত নয়)। সুরক্ষিত দুই-পক্ষীয় হস্তান্তরের মাধ্যমে মালিকানা নিশ্চিত করা হয়।'
                : 'Every application is personally reviewed and decided by real shelter staff or rescuer guardians. We never use AI to decide adoptions.'}
            </p>
          </div>
        </div>

        {/* Adoption Listings Grid & Filters */}
        <Suspense>
          <LinkedAdoptionList onApply={handleApply} />
        </Suspense>
      </main>
    </div>
  );
}
