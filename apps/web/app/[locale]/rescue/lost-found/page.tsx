'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { LostFoundBoard, MOCK_LOST_FOUND_ITEMS } from '../../../../features/rescue';
import { getLostFoundBoard, submitLostFoundSighting, type LostFoundBoardItem } from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { PageHeading, useWorkRole } from '../../../../components/dashboard';

export default function LostFoundBoardPage() {
  const { t, isBangla, locale } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const isInDashboard = useWorkRole() !== null;

  const [items, , loadState] = useLiveData<LostFoundBoardItem[]>(
    (client) => getLostFoundBoard(client),
    { empty: [], sample: MOCK_LOST_FOUND_ITEMS, requireAuth: false }
  );

  const handleSubmitSighting = async (params: {
    reportId: string;
    message: string;
    locationText?: string;
    contactPhone?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    if (needsSignIn) return { success: false, error: t('common:signInNotice.message') };
    try {
      if (isLive) await submitLostFoundSighting(supabase, params);
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  const board = (
    <LoadGate state={loadState}>
      <LostFoundBoard initialItems={items} onSubmitSighting={handleSubmitSighting} />
    </LoadGate>
  );

  if (isInDashboard) {
    return (
      <>
        <PageHeading
          title={t('dash-work:rescuer.lostFoundPage.title')}
          text={t('dash-work:rescuer.lostFoundPage.text')}
        />
        {board}
      </>
    );
  }

  return (
    <div className="text-content-primary">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-soft text-warning border border-warning-line text-xs font-semibold mb-2">
            📢 {isBangla ? 'পাবলিক হারানো ও প্রাপ্ত বোর্ড' : 'Public Lost & Found Board'}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary">
            {isBangla ? 'হারানো ও উদ্ধারকৃত প্রাণীর তালিকা' : 'Lost & Found Pet Board'}
          </h1>
          <p className="text-sm text-content-secondary mt-1 max-w-2xl leading-relaxed">
            {isBangla
              ? 'নাগরিকদের সুরক্ষার স্বার্থে সঠিক অবস্থান ১ কিমি গ্রিডে এবং ফোন নম্বর সম্পূর্ণ গোপন রাখা হয়েছে। প্রাণীটিকে দেখলে "আমি দেখেছি" বাটনে চাপুন।'
              : 'For safety, exact GPS coordinates are rounded to a ~1 km grid and phone numbers are hidden. Seen an animal? Tap "I\'ve Seen It" to contact the reporter.'}
          </p>
        </div>

        <Link href={`/${locale}/rescue/report`}>
          <Button variant="primary" className="font-bold flex items-center gap-1.5 shadow-sm">
            <span>➕</span>
            <span>{isBangla ? 'রিপোর্ট জমা দিন' : 'Report Lost/Found'}</span>
          </Button>
        </Link>
      </div>

      {/* Board Component */}
      {board}
    </div>
  );
}
