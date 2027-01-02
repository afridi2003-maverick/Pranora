'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Plus } from '@pranora/ui';
import { LostFoundBoard, MOCK_LOST_FOUND_ITEMS } from '../../../../features/rescue';
import { getLostFoundBoard, submitLostFoundSighting, type LostFoundBoardItem } from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useCanReportLost } from '../../../../hooks/useCanReportLost';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { PageHeading, useWorkRole } from '../../../../components/dashboard';

export default function LostFoundBoardPage() {
  const { t, isBangla, locale } = useLocale();
  const { supabase, isLive, needsSignIn } = useSession();
  const isInDashboard = useWorkRole() !== null;
  const canReportLost = useCanReportLost();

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
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <PageHeading
          title={isBangla ? 'হারানো ও উদ্ধারকৃত প্রাণীর তালিকা' : 'Lost & Found Pet Board'}
          text={
            isBangla
              ? 'নিরাপত্তার জন্য সঠিক অবস্থান ও ফোন নম্বর গোপন রাখা হয়। প্রাণীটিকে দেখলে "আমি দেখেছি" বাটনে চাপুন।'
              : 'For safety, exact locations and phone numbers are hidden. Seen an animal? Tap "I\'ve Seen It" to tell the reporter.'
          }
        />

        {canReportLost && (
          <Link href={`/${locale}/rescue/report`}>
            <Button variant="primary" leftIcon={<Plus className="h-5 w-5" aria-hidden="true" />}>
              {isBangla ? 'রিপোর্ট জমা দিন' : 'Report Lost/Found'}
            </Button>
          </Link>
        )}
      </div>

      {/* Board Component */}
      {board}
    </div>
  );
}
