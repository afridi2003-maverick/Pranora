'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { CreateAdoptionListingForm, MOCK_ELIGIBLE_PETS } from '../../../../features/adoption';
import {
  checkAdoptionListerEligibility,
  createAdoptionListing,
  getEligiblePetsForAdoption,
  type CreateListingPayload,
  type EligiblePetItem,
  type ListerEligibilityResult,
} from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { useToast } from '../../../../components/ToastProvider';

export default function CreateAdoptionListingPage() {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();

  const [{ lister, pets }, , loadState] = useLiveData<{
    lister: ListerEligibilityResult | null;
    pets: EligiblePetItem[];
  }>(
    async (client) => {
      const lister = await checkAdoptionListerEligibility(client, user!.id);
      const pets = lister.isEligible
        ? await getEligiblePetsForAdoption(client, user!.id, lister.shelterId)
        : [];
      return { lister, pets };
    },
    {
      empty: { lister: null, pets: [] },
      sample: {
        lister: { isEligible: true, role: 'shelter', status: 'verified' },
        pets: MOCK_ELIGIBLE_PETS,
      },
    }
  );

  const handleListingSubmit = async (payload: CreateListingPayload) => {
    try {
      if (isLive) await createAdoptionListing(supabase, user!.id, payload);
      showToast({
        type: 'success',
        message: isBangla ? 'দত্তক তালিকা তৈরি হয়েছে!' : 'Adoption listing created!',
      });
      router.push(`/${locale}/adoption/listings`);
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push(`/${locale}/adoption`)}
              >
                ← {isBangla ? 'তালিকায় ফিরুন' : 'Back to Listings'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push(`/${locale}/adoption/listings`)}
              >
                {t('adoption:mine.title')}
              </Button>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary mt-2">
              {isBangla
                ? 'পোষা প্রাণীর প্রোফাইল থেকে দত্তক তালিকা তৈরি করুন'
                : 'Create Adoption Listing from Pet Profile'}
            </h1>
            <p className="text-sm text-content-secondary mt-1">
              {isBangla
                ? 'যাচাইকৃত আশ্রয়কেন্দ্র বা অনুমোদিত ব্যক্তিদের জন্য নিরাপদ দত্তক তালিকা ব্যবস্থা।'
                : 'Safe adoption listing workflow for verified shelters & approved individuals.'}
            </p>
          </div>
        </div>

        <LoadGate state={loadState}>
          {!lister?.isEligible ? (
            <Card className="p-8 text-center text-content-primary">{t('adoption:create.notApproved')}</Card>
          ) : pets.length === 0 ? (
            <Card className="p-8 text-center space-y-4">
              <p className="text-content-primary">{t('adoption:create.noPets')}</p>
              <Link
                href={`/${locale}/pets`}
                className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-green-600 text-white text-sm font-semibold hover:opacity-90"
              >
                {t('adoption:create.addPet')}
              </Link>
            </Card>
          ) : (
            <CreateAdoptionListingForm
              userRole={lister.role ?? 'adoption_lister'}
              shelterId={lister.shelterId}
              pets={pets}
              onSubmitListing={handleListingSubmit}
              onCancel={() => router.push(`/${locale}/adoption`)}
            />
          )}
        </LoadGate>
      </main>
    </div>
  );
}
