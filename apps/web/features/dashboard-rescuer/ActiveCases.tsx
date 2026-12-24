'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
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
        <ul className="space-y-3">
          {cases.map(({ rescueCase, report, lastUpdate }) => (
            <li key={rescueCase.id}>
              <Card className="p-4 border-stroke-subtle space-y-3">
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
                <div className="grid gap-2 sm:grid-cols-2">
                  <Link
                    href={`/${locale}/rescue/cases/${rescueCase.id}`}
                    className="inline-flex items-center justify-center text-center min-h-[48px] px-5 rounded-pill bg-green-600 text-white text-base font-semibold hover:opacity-90"
                  >
                    {t('dash-work:rescuer.active.open')}
                  </Link>
                  <Button variant="secondary" onClick={() => setUpdatingId(rescueCase.id)}>
                    {t('dash-work:rescuer.active.addUpdate')}
                  </Button>
                  {report.contact_phone && (
                    <a
                      href={`tel:${report.contact_phone}`}
                      className="sm:col-span-2 inline-flex items-center justify-center min-h-[48px] px-5 rounded-pill text-accent text-base font-semibold hover:bg-app-tinted"
                    >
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
