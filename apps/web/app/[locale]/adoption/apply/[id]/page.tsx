'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import {
  AdoptionApplicationForm,
  MOCK_ADOPTION_LISTINGS,
} from '../../../../../features/adoption';
import {
  getAdoptionListingById,
  submitAdoptionApplication,
  type AdoptionListingRow,
  type CreateApplicationPayload,
} from '@pranora/api';
import { useSession } from '../../../../../hooks/useSession';
import { SignInNotice } from '../../../../../components/SignInNotice';
import { useLiveData } from '../../../../../hooks/useLiveData';
import { LoadGate } from '../../../../../components/LoadGate';
import { useToast } from '../../../../../components/ToastProvider';

export default function AdoptionApplyPage() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const listingId = params?.id ?? '';
  const { supabase, user, isLive, needsSignIn } = useSession();
  const { showToast } = useToast();

  const [listing, , loadState] = useLiveData<AdoptionListingRow | null>(
    (client) => getAdoptionListingById(client, listingId),
    {
      empty: null,
      sample: () => MOCK_ADOPTION_LISTINGS.find((l) => l.id === listingId) ?? null,
      deps: [listingId],
      requireAuth: false,
    }
  );

  const handleApplicationSubmit = async (payload: CreateApplicationPayload) => {
    if (needsSignIn) return { success: false, error: t('common:signInNotice.message') };
    try {
      if (isLive) await submitAdoptionApplication(supabase, user!.id, payload);
      showToast({
        type: 'success',
        message: isBangla ? 'আবেদন জমা হয়েছে!' : 'Application submitted!',
      });
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="sr-only">{isBangla ? 'দত্তক আবেদন' : 'Adoption application'}</h1>
        <div className="mb-6 flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/${locale}/adoption`)}
          >
            ← {isBangla ? 'তালিকায় ফিরুন' : 'Back to Listings'}
          </Button>
        </div>

        <LoadGate state={loadState}>
        {needsSignIn ? (
          <SignInNotice />
        ) : listing?.status !== 'available' ? (
          <Card className="p-8 text-center text-content-primary">{t('adoption:listing.unavailable')}</Card>
        ) : (
        <AdoptionApplicationForm
          listing={listing}
          onSubmitApplication={handleApplicationSubmit}
          onCancel={() => router.push(`/${locale}/adoption`)}
        />
        )}
        </LoadGate>
      </main>
    </div>
  );
}
