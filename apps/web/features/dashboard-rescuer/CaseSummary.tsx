'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Chip } from '@pranora/ui';
import type { AnimalReportRow } from '@pranora/api';
import type { UrgencyLevel } from '@pranora/types';
import { formatDateTime } from '../../lib/booking';

const URGENCY_CHIP: Record<UrgencyLevel, 'emergency' | 'pending' | 'neutral'> = {
  critical: 'emergency',
  high: 'pending',
  medium: 'neutral',
  low: 'neutral',
};

/** What the animal is, how urgent it is and roughly where, as shown on every case. */
export function CaseSummary({ report, chip }: { report: AnimalReportRow; chip?: React.ReactNode }) {
  const { t, isBangla } = useLocale();
  return (
    <div className="flex gap-3">
      {report.photos?.[0] && (
        <img
          src={report.photos[0]}
          alt=""
          loading="lazy"
          className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover shrink-0"
        />
      )}
      <div className="min-w-0 flex-1 space-y-1 text-base">
        <h3 className="font-semibold text-content-primary break-words">
          {t(`pets:species.${report.species}`)} · {t(`rescue:report.types.${report.kind}`)}
        </h3>
        {chip ?? (
          <Chip
            variant="status"
            statusType={URGENCY_CHIP[report.urgency]}
            label={t(`dash-work:rescuer.urgency.${report.urgency}`)}
          />
        )}
        {report.area_text && <p className="text-content-primary break-words">{report.area_text}</p>}
        <p className="text-sm text-content-secondary">
          {t('dash-work:rescuer.reportedAt', {
            time: formatDateTime(report.created_at, isBangla),
          })}
        </p>
      </div>
    </div>
  );
}
