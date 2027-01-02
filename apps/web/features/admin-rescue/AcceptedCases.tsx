'use client';

import React, { useState } from 'react';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  caseProgress,
  listAcceptedRescues,
  type AcceptedRescue,
  type CaseProgress,
} from '@pranora/api';
import { useLiveData } from '../../hooks/useLiveData';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { demoState } from '../../lib/demoAdmin';
import { DropdownField } from '../../components/DropdownField';
import { Fact, ReportSummary } from './ReportSummary';
import { UrgencySelect, type UrgencyChoice } from './UrgencySelect';

const PROGRESS_CHIP: Record<CaseProgress, 'pending' | 'neutral' | 'confirmed'> = {
  no_rescuer: 'pending',
  waiting: 'neutral',
  accepted: 'confirmed',
  finished: 'neutral',
};
const PROGRESS = Object.keys(PROGRESS_CHIP) as CaseProgress[];

/** Accepted cases: whether a rescuer took each one, and how far it is. */
export function AcceptedCases() {
  const { t, locale } = useLocale();
  const [cases, , state] = useLiveData<AcceptedRescue[]>(listAcceptedRescues, {
    empty: [],
    sample: () => [...demoState().acceptedRescues],
  });
  const [urgency, setUrgency] = useState<UrgencyChoice>('all');
  const [progress, setProgress] = useState<CaseProgress | 'all'>('all');

  const shown = cases.filter(
    (item) =>
      (urgency === 'all' || item.report.urgency === urgency) &&
      (progress === 'all' || caseProgress(item) === progress)
  );

  return (
    <>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <UrgencySelect value={urgency} onChange={setUrgency} />
        <DropdownField
          label={t('dash-admin:rescue.progress')}
          value={progress}
          onChange={setProgress}
          options={[
            { value: 'all' as const, label: t('dash-admin:rescue.anyProgress') },
            ...PROGRESS.map((value) => ({ value, label: t(`dash-admin:rescue.state.${value}`) })),
          ]}
        />
        <Button variant="secondary" className="col-span-2 sm:col-span-1" onClick={state.reload}>
          {t('dash-admin:rescue.refresh')}
        </Button>
      </div>
      <LoadGate state={state}>
        {shown.length === 0 ? (
          <EmptyState title={t(`dash-admin:rescue.${cases.length ? 'noMatch' : 'noCases'}`)} />
        ) : (
          <ul className="space-y-4">
            {shown.map((item) => {
              const { rescuer, waiting, declined } = item;
              const now = caseProgress(item);
              const people = (count: number) =>
                count > 0 &&
                t('dash-admin:rescue.askedCount', { count: formatNumber(count, locale) });
              return (
                <li key={item.id}>
                  <Card className="p-5">
                    <ReportSummary report={item.report}>
                      <div className="space-y-3 border-t border-stroke-subtle pt-3">
                        <Chip
                          variant="status"
                          statusType={PROGRESS_CHIP[now]}
                          label={t(`dash-admin:rescue.state.${now}`)}
                        />
                        {now === 'no_rescuer' && (
                          <p className="text-base text-content-primary">
                            {t('dash-admin:rescue.nobody')}
                          </p>
                        )}
                        <dl className="grid gap-1 text-sm text-content-secondary sm:grid-cols-2">
                          <Fact label={t('dash-admin:rescue.rescuer')}>{rescuer?.name}</Fact>
                          <Fact label={t('dash-admin:rescue.phone')}>{rescuer?.phone}</Fact>
                          <Fact label={t('dash-admin:rescue.acceptedAt')}>
                            {rescuer?.accepted_at && formatDateTime(rescuer.accepted_at, locale)}
                          </Fact>
                          <Fact label={t('dash-admin:rescue.asked')}>
                            {now === 'waiting' && people(waiting)}
                          </Fact>
                          <Fact label={t('dash-admin:rescue.declinedBy')}>
                            {(now === 'waiting' || now === 'no_rescuer') && people(declined)}
                          </Fact>
                          <Fact label={t('dash-admin:rescue.changedAt')}>
                            {formatDateTime(item.updated_at, locale)}
                          </Fact>
                          <Fact label={t('dash-admin:rescue.outcome')}>
                            {item.outcome && t(`dash-work:rescuer.outcome.${item.outcome}`)}
                          </Fact>
                        </dl>
                      </div>
                    </ReportSummary>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </LoadGate>
    </>
  );
}
