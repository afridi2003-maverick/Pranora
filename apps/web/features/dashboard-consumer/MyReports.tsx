'use client';

import React from 'react';
import { formatDate, useLocale } from '@pranora/i18n';
import { HeartHandshake, type ChipProps } from '@pranora/ui';
import { EmptyState, IconTile } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { loadReports, type ReportItem } from './data';
import { Row } from './ListSection';
import { sampleReports } from './samples';

export const REPORT_TONE: Record<ReportItem['status'], ChipProps['statusType']> = {
  submitted: 'pending',
  under_review: 'pending',
  assigned: 'confirmed',
  rescue_in_progress: 'confirmed',
  closed: 'completed',
  rejected: 'neutral',
  duplicate: 'neutral',
};

export function ReportRow({ report }: { report: ReportItem }) {
  const { t, locale } = useLocale();
  return (
    <Row
      icon={<IconTile Icon={HeartHandshake} />}
      href={`/${locale}/rescue/status?id=${report.id}`}
      title={`${t(`rescue:report.types.${report.kind}`)} · ${t(`pets:species.${report.species}`)}`}
      detail={formatDate(report.created_at, locale)}
      badge={{
        label: t(`dash-consumer:reports.status.${report.status}`),
        tone: REPORT_TONE[report.status],
      }}
    />
  );
}

/** Every report this person sent; each one opens its progress. */
export function MyReports() {
  const { t } = useLocale();
  const { user } = useSession();
  const [reports, , state] = useLiveData<ReportItem[]>(
    (client) => loadReports(client, user!.id, 50),
    { empty: [], sample: sampleReports }
  );

  return (
    <LoadGate state={state}>
      {reports.length === 0 ? (
        <EmptyState title={t('dash-consumer:reports.empty')} />
      ) : (
        <ul className="divide-y divide-stroke-subtle rounded-2xl border border-stroke-subtle bg-app-card">
          {reports.map((report) => (
            <ReportRow key={report.id} report={report} />
          ))}
        </ul>
      )}
    </LoadGate>
  );
}
