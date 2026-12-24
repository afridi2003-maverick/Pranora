'use client';

import React from 'react';
import { useLocale } from '@pranora/i18n';
import { Chip, Clock, MapPin, PawPrint } from '@pranora/ui';
import type { AnimalReportRow } from '@pranora/api';
import type { UrgencyLevel } from '@pranora/types';
import { IconTile } from '../../components/dashboard';
import { formatDateTime } from '../../lib/booking';

const URGENCY_CHIP: Record<UrgencyLevel, 'emergency' | 'pending' | 'neutral'> = {
  critical: 'emergency',
  high: 'pending',
  medium: 'neutral',
  low: 'neutral',
};

const URGENCY_TONE: Record<UrgencyLevel, 'danger' | 'warning' | 'default'> = {
  critical: 'danger',
  high: 'warning',
  medium: 'default',
  low: 'default',
};

/** What the animal is, how urgent it is and roughly where, as shown on every case. */
export function CaseSummary({ report, chip }: { report: AnimalReportRow; chip?: React.ReactNode }) {
  const { t, isBangla } = useLocale();
  return (
    <div className="flex gap-4">
      {report.photos?.[0] ? (
        <img
          src={report.photos[0]}
          alt=""
          loading="lazy"
          className="h-20 w-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-24"
        />
      ) : (
        <IconTile Icon={PawPrint} tone={URGENCY_TONE[report.urgency]} />
      )}
      <div className="min-w-0 flex-1 space-y-1 text-base">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="min-w-0 break-words font-semibold text-content-primary">
            {t(`pets:species.${report.species}`)} · {t(`rescue:report.types.${report.kind}`)}
          </h3>
          {chip ?? (
            <Chip
              variant="status"
              statusType={URGENCY_CHIP[report.urgency]}
              label={t(`dash-work:rescuer.urgency.${report.urgency}`)}
            />
          )}
        </div>
        {report.area_text && (
          <p className="flex items-start gap-2 text-content-primary">
            <MapPin className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span className="min-w-0 break-words">{report.area_text}</span>
          </p>
        )}
        <p className="flex items-start gap-2 text-sm text-content-secondary">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {t('dash-work:rescuer.reportedAt', {
            time: formatDateTime(report.created_at, isBangla),
          })}
        </p>
      </div>
    </div>
  );
}
