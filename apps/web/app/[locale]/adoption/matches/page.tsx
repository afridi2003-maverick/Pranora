'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Target } from '@pranora/ui';
import { SmartMatchList, type AdoptionListingPreview } from '../../../../features/adoption';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import {
  getAdoptionMatches,
  getAdopterPreferences,
  saveAdopterPreferences,
  MOCK_ADOPTION_MATCHES,
} from '@pranora/api';
import type { AdoptionMatch, AdopterPreference } from '@pranora/validation';

export default function SmartAdoptionMatchesPage() {
  const { locale, isBangla } = useLocale();
  const router = useRouter();
  const { supabase, user, isLive } = useSession();

  const [{ preferences, matches }, setData, loadState] = useLiveData<{
    preferences: AdopterPreference | null;
    matches: AdoptionMatch[];
  }>(
    async (client) => {
      const [preferences, matches] = await Promise.all([
        getAdopterPreferences(client, user!.id),
        getAdoptionMatches(client, user!.id, 15),
      ]);
      return { preferences, matches };
    },
    {
      empty: { preferences: null, matches: [] },
      sample: { preferences: null, matches: MOCK_ADOPTION_MATCHES },
    }
  );

  const handleSavePreferences = async (preferences: AdopterPreference) => {
    if (isLive) {
      await saveAdopterPreferences(supabase, user!.id, preferences);
      loadState.reload();
    } else {
      setData((prev) => ({ ...prev, preferences }));
    }
  };

  const handleApply = (listing: AdoptionListingPreview) => {
    router.push(`/${locale}/adoption/apply/${listing.id}`);
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary py-8">
      <main className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Navigation header */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push(`/${locale}/adoption`)}
            className="text-xs"
          >
            ← {isBangla ? 'সকল দত্তক তালিকায় ফিরে যান' : 'Back to All Listings'}
          </Button>
        </div>

        {/* Page Hero */}
        <div className="text-center space-y-2 mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-app-tinted text-accent text-xs font-semibold">
            <span><Target className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
            <span>{isBangla ? 'স্মার্ট দত্তক ম্যাচিং' : 'Smart Adoption Matching'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary">
            {isBangla
              ? 'আপনার জীবনধারার সাথে সবচেয়ে সামঞ্জস্যপূর্ণ সঙ্গী'
              : 'Find Your Perfectly Matched Pet'}
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary max-w-xl mx-auto">
            {isBangla
              ? 'আপনার বাসস্থান, সময় এবং পরিবারের বৈশিষ্ট্যের সাথে খাপ খাইয়ে প্রতিটি প্রাণীর জন্য ম্যাচ স্কোর গণনা করা হয়।'
              : 'Our matching algorithm computes a compatibility score based on your lifestyle, home, and preferences.'}
          </p>
        </div>

        {/* Main Content */}
        <LoadGate state={loadState}>
          <SmartMatchList
            initialMatches={matches}
            currentPreferences={preferences}
            onSavePreferences={handleSavePreferences}
            onApplyAdoption={handleApply}
          />
        </LoadGate>
      </main>
    </div>
  );
}
