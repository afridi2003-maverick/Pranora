'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { addRescueCaseUpdate, listActiveRescueCases, type ActiveRescueCase } from '@pranora/api';
import { AddCaseUpdateSchema } from '@pranora/validation';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { CaseSummary } from './CaseSummary';
import { sampleActive } from './sampleData';
import { UpdateForm } from './UpdateForm';

const STATUS_KEY = {
  submitted: 'submitted',
  under_review: 'underReview',
  assigned: 'assigned',
  rescue_in_progress: 'rescueInProgress',
  closed: 'closed',
  rejected: 'rejected',
  duplicate: 'duplicate',
} as const;

export function ActiveCases({ version }: { version: number }) {
  const { t, locale } = useLocale();
  const { supabase, user, isLive } = useSession();
  const [cases, setCases, loadState] = useLiveData<ActiveRescueCase[]>(
    (client) => listActiveRescueCases(client, user!.id),
    { empty: [], sample: sampleActive, deps: [version] }
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function saveUpdate(caseId: string, note: string, photos: string[]) {
    if (isLive) {
      const input = AddCaseUpdateSchema.parse({ case_id: caseId, note: note || null, photos });
      await addRescueCaseUpdate(supabase, user!.id, input);
    }
    setCases((prev) =>
      prev.map((c) =>
        c.rescueCase.id === caseId
          ? { ...c, lastUpdate: { note: note || null, created_at: new Date().toISOString() } }
          : c
      )
    );
    setUpdatingId(null);
  }

  return (
    <LoadGate state={loadState}>
      {cases.length === 0 ? (
        <Card className="p-6 text-center text-content-secondary">{t('dash-work:rescuer.active.empty')}</Card>
      ) : (
        <ul className="space-y-3">
          {cases.map(({ rescueCase, report, lastUpdate }) => (
            <li key={rescueCase.id}>
              <Card className="p-4 sm:p-5 space-y-3">
                <CaseSummary report={report} />
                <p className="text-sm text-content-primary">
                  {t('dash-work:rescuer.active.status')}: {t(`rescue:caseStatus.${STATUS_KEY[rescueCase.status]}`)}
                </p>
                {lastUpdate?.note && (
                  <p className="text-sm text-content-secondary break-words">
                    {t('dash-work:rescuer.active.lastNote')}: {lastUpdate.note}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`/${locale}/rescue/cases/${rescueCase.id}`}
                    className="inline-flex items-center justify-center text-center min-h-[48px] px-3.5 rounded-pill bg-green-600 text-white text-sm font-semibold hover:opacity-90"
                  >
                    {t('dash-work:rescuer.active.open')}
                  </Link>
                  <Button size="sm" variant="secondary" onClick={() => setUpdatingId(rescueCase.id)}>
                    {t('dash-work:rescuer.active.addUpdate')}
                  </Button>
                  {report.contact_phone && (
                    <a
                      href={`tel:${report.contact_phone}`}
                      className="col-span-2 inline-flex items-center justify-center min-h-[48px] px-3.5 rounded-pill text-accent text-sm font-semibold hover:bg-app-tinted"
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
