import React from 'react';
import type { AnimalReportRow } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { ArrowUpRight } from '@pranora/ui';
import { formatDateTime } from '../../lib/booking';
import { DISTRICT_MAP } from '../../lib/districts';

/**
 * What helps a rescuer decide. The database sends a place rounded to about 1 km and no phone number
 * until the case is accepted.
 */
export function OfferDetails({ report }: { report: AnimalReportRow }) {
  const { t, isBangla } = useLocale();
  const text = (key: string) => t(`dash-work:rescuer.offers.details.${key}`);
  const district = report.district_id ? DISTRICT_MAP[report.district_id] : undefined;
  const hasPlace = typeof report.lat === 'number' && typeof report.lng === 'number';
  const morePhotos = (report.photos ?? []).slice(1);

  const rows: Array<[string, string]> = [
    [text('happened'), text(`kinds.${report.kind}`)],
    [text('urgency'), text(`urgencies.${report.urgency}`)],
  ];
  if (district) rows.push([text('district'), isBangla ? district.bn : district.en]);
  if (report.last_seen_at) {
    rows.push([text('lastSeen'), formatDateTime(report.last_seen_at, isBangla)]);
  }
  rows.push([text('description'), report.description?.trim() || text('noDescription')]);

  return (
    <div className="space-y-3 border-t border-stroke-subtle pt-3 text-base">
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="sm:flex sm:gap-3">
            <dt className="shrink-0 text-sm text-content-secondary sm:w-36 sm:pt-0.5">{label}</dt>
            <dd className="min-w-0 whitespace-pre-line break-words text-content-primary">{value}</dd>
          </div>
        ))}
      </dl>
      {morePhotos.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {morePhotos.map((photo, i) => (
            <li key={photo}>
              <img
                src={photo}
                alt={t('dash-work:rescuer.offers.details.photo', { number: i + 2 })}
                loading="lazy"
                className="h-20 w-20 rounded-xl object-cover sm:h-24 sm:w-24"
              />
            </li>
          ))}
        </ul>
      )}
      {hasPlace && (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${report.lat},${report.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[48px] items-center gap-1 font-semibold text-accent hover:underline"
        >
          {text('map')}
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
