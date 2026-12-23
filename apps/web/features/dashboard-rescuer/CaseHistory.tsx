'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card, Chip } from '@pranora/ui';
import { listFinishedRescueCases, type Page, type RescueCaseWithReport } from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { PagerButtons } from '../provider/PagerButtons';
import { CaseSummary } from './CaseSummary';
import { sampleFinished } from './sampleData';

export function CaseHistory({ version }: { version: number }) {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, , loadState] = useLiveData<Page<RescueCaseWithReport>>(
    (client) => listFinishedRescueCases(client, user!.id, { page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => ({ items: sampleFinished(), hasMore: false }),
      deps: [page, version],
    }
  );

  return (
    <LoadGate state={loadState}>
      {items.length === 0 ? (
        <Card className="p-6 text-center text-content-secondary">{t('dash-work:rescuer.history.empty')}</Card>
      ) : (
        <ul className="space-y-3">
          {items.map(({ rescueCase, report }) => (
            <li key={rescueCase.id}>
              <Card className="p-4 sm:p-5 space-y-2">
                <CaseSummary
                  report={report}
                  chip={
                    <Chip
                      variant="status"
                      statusType="completed"
                      label={t(
                        rescueCase.outcome
                          ? `dash-work:rescuer.outcome.${rescueCase.outcome}`
                          : `rescue:caseStatus.${rescueCase.status}`
                      )}
                    />
                  }
                />
                <Link
                  href={`/${locale}/rescue/cases/${rescueCase.id}`}
                  className="inline-flex items-center min-h-[48px] text-accent text-sm font-semibold"
                >
                  {t('dash-work:rescuer.active.open')}
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
    </LoadGate>
  );
}
