'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { LostFoundBoard, MOCK_LOST_FOUND_ITEMS } from '../../../../features/rescue';
import { closeLostNotice, getLostFoundBoard, submitLostFoundSighting, type LostFoundBoardItem } from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { PageHeading, useWorkRole } from '../../../../components/dashboard';

export default function LostFoundBoardPage() {
  const { t, isBangla } = useLocale();
  const { supabase, roles, isLive, needsSignIn } = useSession();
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

  // A hint for the page only: the database checks it again
  const isAdmin = roles.some(
    (r) => (r.role === 'admin' || r.role === 'superadmin') && r.status === 'verified'
  );
  const remove = async (reportId: string) => {
    if (isLive) await closeLostNotice(supabase, reportId);
  };

  const board = (
    <LoadGate state={loadState}>
      <LostFoundBoard initialItems={items} onSubmitSighting={handleSubmitSighting} onRemove={isAdmin ? remove : undefined} />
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
      <div className="mb-8">
        <PageHeading
          title={t('dash-work:rescuer.lostFoundPage.title')}
          text={
            isBangla
              ? 'নিরাপত্তার জন্য সঠিক অবস্থান ও ফোন নম্বর গোপন রাখা হয়। প্রাণীটিকে দেখলে "আমি দেখেছি" বাটনে চাপুন।'
              : 'For safety, exact locations and phone numbers are hidden. Seen an animal? Tap "I\'ve Seen It" to tell the reporter.'
          }
        />
      </div>

      {/* Board Component */}
      {board}
    </div>
  );
}
