'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Phone } from '@pranora/ui';
import { addRescueCaseUpdate, listActiveRescueCases, type ActiveRescueCase } from '@pranora/api';
import { AddCaseUpdateSchema } from '@pranora/validation';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { addDemoCaseUpdate, demoActiveCases } from '../../lib/demoWork';
import { CASE_STATUS_KEY } from '../rescue/caseStatus';
import { CaseSummary } from './CaseSummary';
import { UpdateForm } from './UpdateForm';

export function ActiveCases({ version }: { version: number }) {
  const { t, locale } = useLocale();
  const { supabase, user, isLive } = useSession();
  const { showToast } = useToast();
  const [cases, setCases, loadState] = useLiveData<ActiveRescueCase[]>(
    (client) => listActiveRescueCases(client, user!.id),
    { empty: [], sample: demoActiveCases, deps: [version] }
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function saveUpdate(caseId: string, note: string, photos: string[]) {
    if (isLive) {
      const input = AddCaseUpdateSchema.parse({
        case_id: caseId,
        note: note || null,
        photos,
      });
      await addRescueCaseUpdate(supabase, user!.id, input);
    } else {
      addDemoCaseUpdate(caseId, { note, photos });
    }
    setCases((prev) =>
      prev.map((c) =>
        c.rescueCase.id === caseId
          ? {
              ...c,
              lastUpdate: {
                note: note || null,
                created_at: new Date().toISOString(),
              },
            }
          : c
      )
    );
    showToast({ type: 'success', message: t('dash-work:common.saved') });
    setUpdatingId(null);
  }

  return (
    <LoadGate state={loadState}>
      {cases.length === 0 ? (
        <EmptyState title={t('dash-work:rescuer.active.empty')} />
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2 xl:[&>li:only-child]:col-span-2">
          {cases.map(({ rescueCase, report, lastUpdate }) => (
            <li key={rescueCase.id}>
              <Card className="flex h-full flex-col gap-3 !p-4">
                <CaseSummary report={report} />
                <p className="text-base text-content-primary">
                  {t('dash-work:rescuer.active.status')}:{' '}
                  {t(`rescue:caseStatus.${CASE_STATUS_KEY[rescueCase.status]}`)}
                </p>
                {lastUpdate?.note && (
                  <p className="text-base text-content-secondary break-words">
                    {t('dash-work:rescuer.active.lastNote')}: {lastUpdate.note}
                  </p>
                )}
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Link
                    href={`/${locale}/rescue/cases/${rescueCase.id}`}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-green-600 px-5 text-center text-base font-medium text-white hover:bg-green-700"
                  >
                    {t('dash-work:rescuer.active.open')}
                  </Link>
                  <Button variant="secondary" onClick={() => setUpdatingId(rescueCase.id)}>
                    {t('dash-work:rescuer.active.addUpdate')}
                  </Button>
                  {report.contact_phone && (
                    <a
                      href={`tel:${report.contact_phone}`}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-pill px-4 text-base font-medium text-accent hover:bg-app-tinted"
                    >
                      <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {t('dash-work:rescuer.active.call')}
                    </a>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {updatingId && (
        <UpdateForm
          onSave={(note, photos) => saveUpdate(updatingId, note, photos)}
          onClose={() => setUpdatingId(null)}
        />
      )}
    </LoadGate>
  );
}
