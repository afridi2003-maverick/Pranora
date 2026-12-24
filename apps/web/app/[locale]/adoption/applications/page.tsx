'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import {
  AdoptionApplicationStatusTracker,
  MOCK_MY_APPLICATIONS,
} from '../../../../features/adoption';
import {
  getMyApplicationsWithListings,
  withdrawAdoptionApplication,
  type AdoptionApplicationWithListing,
} from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';

export default function MyAdoptionApplicationsPage() {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [applications, , loadState] = useLiveData<AdoptionApplicationWithListing[]>(
    (client) => getMyApplicationsWithListings(client, user!.id),
    { empty: [], sample: MOCK_MY_APPLICATIONS }
  );

  const handleWithdraw = async (applicationId: string) => {
    try {
      if (isLive) await withdrawAdoptionApplication(supabase, applicationId, user!.id);
      showToast({
        type: 'info',
        message: isBangla ? 'আবেদন প্রত্যাহার করা হয়েছে' : 'Application withdrawn',
      });
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  const handleViewListing = (listingId: string) => {
    router.push(`/${locale}/adoption?listingId=${listingId}`);
  };

  const handleGoToHandover = (listingId: string) => {
    router.push(`/${locale}/adoption/handover/${listingId}`);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-content-primary sm:text-3xl">
            {isBangla ? 'আমার দত্তক আবেদনসমূহ' : 'My Adoption Applications'}
          </h1>
          <p className="mt-1 text-base text-content-secondary">
            {isBangla
              ? 'আবেদনের বর্তমান স্থিতি ও মানব পর্যালোচনার অগ্রগতি ট্র্যাক করুন।'
              : 'Track the status and review progress of your adoption requests.'}
          </p>
        </div>
        <Button variant="secondary" onClick={() => router.push(`/${locale}/adoption`)}>
          {t('dash-consumer:adoption.browse')}
        </Button>
      </div>

      <LoadGate state={loadState}>
        <AdoptionApplicationStatusTracker
          initialApplications={applications}
          onWithdrawApplication={handleWithdraw}
          onViewListing={handleViewListing}
          onGoToHandover={handleGoToHandover}
        />
      </LoadGate>
    </>
  );
}
