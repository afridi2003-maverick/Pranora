'use client';

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { ArrowRight, Button } from '@pranora/ui';
import {
  RescueCaseDetails,
  MOCK_POTENTIAL_DUPLICATES,
  MOCK_CASE_DETAILS,
  type RescueCaseFullDetails,
} from '../../../../../features/rescue';
import {
  addRescueCaseUpdate,
  closeRescueCase,
  findPotentialDuplicateReports,
  getRescueCaseWithReport,
  mergeAnimalReports,
  getRescueCaseUpdates,
  type PotentialDuplicateReport,
} from '@pranora/api';
import type { RescueStatus, RescueOutcome } from '@pranora/types';
import { useSession } from '../../../../../hooks/useSession';
import { useLiveData } from '../../../../../hooks/useLiveData';
import { LoadGate } from '../../../../../components/LoadGate';
import { addDemoCaseUpdate, closeDemoCase, demoCase } from '../../../../../lib/demoWork';
import { EmptyState, PageHeading } from '../../../../../components/dashboard';
import { useToast } from '../../../../../components/ToastProvider';

export default function RescueCasePage() {
  const { t, isBangla, locale } = useLocale();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const caseId = params?.id ?? '';
  const { supabase, user, roles, isLive, isLoading } = useSession();
  const { showToast } = useToast();

  // Shelters and admins merge reports; rescuers only work on their case.
  const canDispatch =
    (!isLive && !roles.some((r) => r.role === 'rescuer')) ||
    roles.some(
      (r) => ['shelter', 'admin', 'superadmin'].includes(r.role) && r.status === 'verified'
    );

  const [data, , loadState] = useLiveData<{
    details: RescueCaseFullDetails;
    duplicates: PotentialDuplicateReport[];
  } | null>(
    async (client) => {
      const found = await getRescueCaseWithReport(client, caseId);
      if (!found) return null;
      const [updates, duplicates] = await Promise.all([
        getRescueCaseUpdates(client, caseId),
        canDispatch ? findPotentialDuplicateReports(client, found.report.id) : [],
      ]);
      return { details: { ...found, updates }, duplicates };
    },
    {
      empty: null,
      sample: () => {
        const details = demoCase(caseId) ?? MOCK_CASE_DETAILS[caseId];
        return details
          ? {
              details,
              duplicates: MOCK_POTENTIAL_DUPLICATES[details.report.id] ?? [],
            }
          : null;
      },
      deps: [caseId, canDispatch, isLoading],
    }
  );

  /** Runs a change, then loads the case again so the page shows what was really saved. */
  const save = async (change: () => Promise<unknown>, message: string, changeDemo?: () => void) => {
    try {
      if (isLive) await change();
      else changeDemo?.();
      showToast({ type: 'success', message });
      if (isLive) loadState.reload();
      return { success: true };
    } catch {
      return { success: false, error: t('common:load.actionFailed') };
    }
  };

  const handleAddUpdate = async (payload: {
    case_id: string;
    note?: string | null;
    status?: RescueStatus | null;
    photos?: string[];
  }): Promise<{ error?: string }> => {
    return save(
      () => addRescueCaseUpdate(supabase, user!.id, payload),
      isBangla ? 'আপডেট যোগ হয়েছে' : 'Update added',
      () => addDemoCaseUpdate(payload.case_id, payload)
    );
  };

  const handleCloseCase = async (payload: {
    case_id: string;
    outcome: RescueOutcome;
    note?: string | null;
    pet_id?: string | null;
  }): Promise<{ error?: string }> => {
    return save(
      () =>
        closeRescueCase(supabase, payload.case_id, payload.outcome, payload.note, payload.pet_id),
      isBangla ? 'কেস সম্পন্ন হয়েছে' : 'Case closed',
      () => closeDemoCase(payload.case_id, payload.outcome, payload.note)
    );
  };

  return (
    <>
      <Button
        variant="ghost"
        className="-ml-3 self-start"
        onClick={() => router.push(`/${locale}/rescue/assignments`)}
      >
        <ArrowRight className="mr-2 h-5 w-5 rotate-180" aria-hidden="true" />
        {t('dash-work:rescuer.casePage.back')}
      </Button>
      <PageHeading title={t('dash-work:rescuer.casePage.title')} />
      {/* Case Details & Updates Timeline */}
      <LoadGate state={loadState}>
        {!data ? (
          <EmptyState title={t('rescue:case.notFound')} />
        ) : (
          <>
            <RescueCaseDetails
              initialDetails={data.details}
              initialDuplicates={data.duplicates}
              onAddUpdate={handleAddUpdate}
              onCloseCase={handleCloseCase}
              onMergeDuplicate={(duplicateId, targetId) =>
                save(
                  () => mergeAnimalReports(supabase, duplicateId, targetId),
                  t('rescue:case.merged')
                )
              }
            />
          </>
        )}
      </LoadGate>
    </>
  );
}
