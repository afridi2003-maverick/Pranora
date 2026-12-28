'use client';

import React from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import {
  AdoptionApplicationForm,
  MOCK_ADOPTION_LISTINGS,
} from '../../../../../features/adoption';
import {
  getAdoptionListingById,
  getMyApplications,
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

  const [{ listing, hasApplied }, , loadState] = useLiveData<{
    listing: AdoptionListingRow | null;
    /** The database takes one application per person for each animal, even after a withdrawal. */
    hasApplied: boolean;
  }>(
    async (client) => {
      const [listing, applications] = await Promise.all([
        getAdoptionListingById(client, listingId),
        user ? getMyApplications(client, user.id) : [],
      ]);
      return { listing, hasApplied: applications.some((a) => a.listing_id === listingId) };
    },
    {
      empty: { listing: null, hasApplied: false },
      sample: () => ({
        listing: MOCK_ADOPTION_LISTINGS.find((l) => l.id === listingId) ?? null,
        hasApplied: false,
      }),
      deps: [listingId],
      requireAuth: false,
    }
  );

  const blocked = hasApplied
    ? t('adoption:application.already')
    : listing && user && listing.posted_by === user.id
      ? t('adoption:listing.own')
      : listing?.status !== 'available'
        ? t('adoption:listing.unavailable')
        : null;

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
        ) : blocked || !listing ? (
          <Card className="p-8 text-center text-content-primary space-y-4">
            <p>{blocked}</p>
            {hasApplied && (
              <Link
                href={`/${locale}/adoption/applications`}
                className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-green-600 text-white text-sm font-semibold hover:opacity-90"
              >
                {t('adoption:application.myApplications')}
              </Link>
            )}
          </Card>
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
