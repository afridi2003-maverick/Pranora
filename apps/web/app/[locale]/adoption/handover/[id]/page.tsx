'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import {
  AdoptionHandoverCard,
  findHandoverByIdOrListing,
} from '../../../../../features/adoption';
import { confirmHandover, getHandoverDetails, type HandoverDetails } from '@pranora/api';
import { useSession } from '../../../../../hooks/useSession';
import { useLiveData } from '../../../../../hooks/useLiveData';
import { LoadGate } from '../../../../../components/LoadGate';
import { useToast } from '../../../../../components/ToastProvider';

export default function AdoptionHandoverPage() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const idOrListingId = params?.id ?? '';
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();

  const [handoverDetails, , loadState] = useLiveData<HandoverDetails | null>(
    (client) => getHandoverDetails(client, idOrListingId),
    {
      empty: null,
      sample: () => findHandoverByIdOrListing(idOrListingId) ?? null,
      deps: [idOrListingId],
    }
  );

  const handleConfirmHandover = async (handoverId: string) => {
    try {
      if (isLive) await confirmHandover(supabase, handoverId);
      showToast({
        type: 'success',
        message: isBangla ? 'হস্তান্তর নিশ্চিত হয়েছে!' : 'Handover confirmed!',
      });
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="sr-only">{isBangla ? 'দত্তক হস্তান্তর' : 'Adoption handover'}</h1>
        <div className="flex items-center justify-between gap-4 mb-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/${locale}/adoption/applications`)}
          >
            ← {isBangla ? 'আমার আবেদনে ফিরুন' : 'Back to Applications'}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/${locale}/adoption`)}
          >
            {isBangla ? 'পাবলিক তালিকা' : 'Browse Listings'}
          </Button>
        </div>

        <LoadGate state={loadState}>
        {handoverDetails ? (
          <AdoptionHandoverCard
            initialDetails={handoverDetails}
            currentUserId={isLive ? user!.id : 'user-current'}
            onConfirmHandover={handleConfirmHandover}
            onBack={() => router.push(`/${locale}/adoption/applications`)}
          />
        ) : (
          <Card className="p-8 text-center space-y-4">
            <p className="text-content-secondary">
              {isBangla ? 'হস্তান্তরের তথ্য পাওয়া যায়নি।' : 'Handover record not found.'}
            </p>
            <Button
              variant="primary"
              onClick={() => router.push(`/${locale}/adoption/applications`)}
            >
              {isBangla ? 'আবেদন তালিকায় ফিরুন' : 'Back to Applications'}
            </Button>
          </Card>
        )}
        </LoadGate>
      </main>
    </div>
  );
}
