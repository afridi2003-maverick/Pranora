'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card, Chip } from '@pranora/ui';
import { listFinishedRescueCases, type Page, type RescueCaseWithReport } from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { demoFinishedCases } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';
import { CaseSummary } from './CaseSummary';

export function CaseHistory() {
  const { t, locale } = useLocale();
  const { user } = useSession();
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, , loadState] = useLiveData<Page<RescueCaseWithReport>>(
    (client) => listFinishedRescueCases(client, user!.id, { page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoFinishedCases(page),
      deps: [page],
    }
  );

  return (
    <LoadGate state={loadState}>
      {items.length === 0 ? (
        <EmptyState title={t('dash-work:rescuer.history.empty')} />
      ) : (
        <ul className="space-y-3">
          {items.map(({ rescueCase, report }) => (
            <li key={rescueCase.id}>
              <Card className="p-4 border-stroke-subtle space-y-2">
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
                  className="inline-flex items-center min-h-[48px] text-accent text-base font-semibold"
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
