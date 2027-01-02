import React from 'react';
import { formatDateTime, useLocale } from '@pranora/i18n';
import { Chip } from '@pranora/ui';
import type { UrgentRescueReportItem } from '@pranora/api';
import type { UrgencyLevel } from '@pranora/types';

const URGENCY_CHIP: Record<UrgencyLevel, 'emergency' | 'pending' | 'confirmed' | 'neutral'> = {
  critical: 'emergency',
  high: 'pending',
  medium: 'confirmed',
  low: 'neutral',
};

/** One line of facts. Left out when there is nothing to tell. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="min-w-0 break-words">
      <dt className="inline font-semibold">{label}: </dt>
      <dd className="inline">{children}</dd>
    </div>
  );
}

/** What was reported, where and by whom, with what follows from it below. */
export function ReportSummary({
  report,
  children,
}: {
  report: UrgentRescueReportItem;
  children: React.ReactNode;
}) {
  const { t, locale } = useLocale();
  const species = t(`pets:species.${report.species}`);
  return (
    <div className="flex flex-col items-start gap-4 md:flex-row">
      {report.photos[0] && (
        <img
          src={report.photos[0]}
          alt={species}
          loading="lazy"
          className="h-36 w-full shrink-0 rounded-xl object-cover md:w-36"
        />
      )}
      <div className="w-full min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Chip
            variant="status"
            statusType={URGENCY_CHIP[report.urgency]}
            label={t(`dash-work:rescuer.urgency.${report.urgency}`)}
          />
          <h2 className="text-base font-semibold text-content-primary">
            {t(`rescue:report.types.${report.kind}`)} · {species}
          </h2>
          <span className="text-sm text-content-secondary">
            {formatDateTime(report.created_at, locale)}
          </span>
        </div>
        <p className="break-words text-base text-content-primary">
          {report.description ?? t('dash-admin:rescue.noDescription')}
        </p>
        <dl className="grid gap-1 text-sm text-content-secondary sm:grid-cols-2">
          <Fact label={t('dash-admin:rescue.area')}>{report.area_text}</Fact>
          <Fact label={t('dash-admin:rescue.reporter')}>{report.reporter_name}</Fact>
          <Fact label={t('dash-admin:rescue.phone')}>{report.contact_phone}</Fact>
        </dl>
        {children}
      </div>
    </div>
  );
}
