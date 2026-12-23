'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Card } from '@pranora/ui';
import {
  RescuerCasesList,
  RescuerProfileCard,
  MOCK_ASSIGNMENTS,
} from '../../../../features/rescue';
import {
  respondToAssignment,
  getMyAssignmentsWithReports,
  getRescuerProfile,
  upsertRescuerProfile,
  type RescueAssignmentWithReport,
  type RescuerProfileRow,
} from '@pranora/api';
import type { SpeciesType } from '@pranora/types';
import { useSession } from '../../../../hooks/useSession';
import { useLiveData } from '../../../../hooks/useLiveData';
import { LoadGate } from '../../../../components/LoadGate';
import { getCurrentCoords } from '../../../../lib/geolocation';
import { DISTRICT_MAP } from '../../../../lib/districts';
import { useToast } from '../../../../components/ToastProvider';

export default function RescuerAssignmentsPage() {
  const { t, isBangla, locale } = useLocale();
  const router = useRouter();
  const { supabase, user, roles, isLive } = useSession();
  const { showToast } = useToast();

  const isRescuer = !isLive || roles.some((r) => r.role === 'rescuer' && r.status === 'verified');

  const [{ profile, assignments }, , loadState] = useLiveData<{
    profile: RescuerProfileRow | null;
    assignments: RescueAssignmentWithReport[];
  }>(
    async (client) => {
      const [profile, assignments] = await Promise.all([
        getRescuerProfile(client, user!.id),
        getMyAssignmentsWithReports(client, user!.id),
      ]);
      return { profile, assignments };
    },
    {
      empty: { profile: null, assignments: [] },
      sample: { profile: null, assignments: MOCK_ASSIGNMENTS },
    }
  );
  const district = profile?.district_id ? DISTRICT_MAP[profile.district_id] : undefined;

  const handleSaveProfile = async (next: {
    isAvailable: boolean;
    radiusKm: number;
    species: SpeciesType[];
  }) => {
    if (!isLive) return;
    // Offers are matched by distance, so without a place this rescuer is never found.
    const coords = await getCurrentCoords();
    if (!coords && !profile?.base_location) throw new Error(t('rescue:rescuer.needLocation'));
    await upsertRescuerProfile(supabase, {
      userId: user!.id,
      radiusKm: next.radiusKm,
      species: next.species,
      isAvailable: next.isAvailable,
      ...(coords ?? {}),
    });
  };

  const handleRespond = async (
    assignmentId: string,
    accept: boolean,
    declineReason?: string
  ): Promise<void> => {
    if (isLive) await respondToAssignment(supabase, assignmentId, accept, declineReason);
    showToast({
      type: 'success',
      message: accept
        ? isBangla
          ? 'অ্যাসাইনমেন্ট গৃহীত হয়েছে'
          : 'Assignment accepted'
        : isBangla
          ? 'অ্যাসাইনমেন্ট প্রত্যাখ্যাত হয়েছে'
          : 'Assignment declined',
    });
    // The exact place and phone number are readable only after accepting.
    if (isLive) loadState.reload();
  };

  return (
    <div className="min-h-screen bg-app-bg text-content-primary">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {/* Header & Coordinator Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-app-tinted text-primary border border-stroke-medium text-xs font-semibold mb-2">
              🚑 {isBangla ? 'উদ্ধারকারী পোর্টাল' : 'Rescuer Portal'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-content-primary">
              {isBangla ? 'দায়িত্বপ্রাপ্ত ও প্রস্তাবিত কেসসমূহ' : 'Assigned & Offered Rescue Cases'}
            </h1>
            <p className="text-sm text-content-secondary mt-1">
              {isBangla
                ? 'সমন্বয়কারী দল কর্তৃক আপনাকে পাঠানো কেস গ্রহণ বা প্রত্যাখ্যান করুন এবং চলমান উদ্ধার কাজ পরিচালনা করুন।'
                : 'Accept or decline dispatched cases and manage active on-site rescues.'}
            </p>
          </div>

        </div>

        <LoadGate state={loadState}>
          {!isRescuer ? (
            <Card className="p-8 text-center text-content-primary">{t('rescue:rescuer.notRescuer')}</Card>
          ) : (
            <>
              <RescuerProfileCard
                initialAvailable={profile?.is_available}
                initialRadiusKm={profile ? Number(profile.radius_km) : undefined}
                initialSpecies={profile?.species}
                districtName={district && (isBangla ? district.bn : district.en)}
                onSave={handleSaveProfile}
              />
              <RescuerCasesList
                initialAssignments={assignments}
                onRespond={handleRespond}
                onViewCase={(caseId) => router.push(`/${locale}/rescue/cases/${caseId}`)}
              />
            </>
          )}
        </LoadGate>
      </main>
    </div>
  );
}
