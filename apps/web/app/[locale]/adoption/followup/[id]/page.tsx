'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import {
  AdoptionFollowupCard,
  findFollowupById,
  getFollowupsForHandover,
} from '../../../../../features/adoption';
import { getFollowupDetails, submitAdoptionFollowup, type FollowupDetails } from '@pranora/api';
import { useSession } from '../../../../../hooks/useSession';
import { useLiveData } from '../../../../../hooks/useLiveData';
import { LoadGate } from '../../../../../components/LoadGate';
import { useToast } from '../../../../../components/ToastProvider';

export default function AdoptionFollowupPage() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id ?? '';
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();

  // The link can carry a follow-up id or a handover id.
  const [followupsList, , loadState] = useLiveData<FollowupDetails[]>(
    (client) => getFollowupDetails(client, id),
    {
      empty: [],
      sample: () => getFollowupsForHandover(findFollowupById(id)?.followup.handover_id ?? id),
      deps: [id],
    }
  );

  const handleSubmitFollowup = async (
    followupId: string,
    payload: {
      wellbeing: 'good' | 'okay' | 'needs_help';
      note?: string | null;
      photos: string[];
    }
  ) => {
    try {
      if (isLive) {
        await submitAdoptionFollowup(
          supabase,
          followupId,
          payload.wellbeing,
          payload.note,
          payload.photos
        );
      }
      showToast({
        type: 'success',
        message: isBangla ? 'ফলো-আপ জমা হয়েছে!' : 'Follow-up submitted!',
      });
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="sr-only">{isBangla ? 'দত্তক পরবর্তী খোঁজখবর' : 'Adoption follow-up'}</h1>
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
        {followupsList.length > 0 ? (
          <AdoptionFollowupCard
            followups={followupsList}
            initialSelectedId={followupsList.some((f) => f.followup.id === id) ? id : undefined}
            onSubmitFollowup={handleSubmitFollowup}
            onBack={() => router.push(`/${locale}/adoption/applications`)}
          />
        ) : (
          <Card className="p-8 text-center space-y-4">
            <p className="text-content-secondary">
              {isBangla ? 'ফলো-আপ তথ্য পাওয়া যায়নি।' : 'Follow-up records not found.'}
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
