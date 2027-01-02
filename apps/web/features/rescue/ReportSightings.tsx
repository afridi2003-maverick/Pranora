'use client';

import React, { useState } from 'react';
import {
  getReportSightings,
  shareSightingContact,
  type LostFoundSightingRow,
} from '@pranora/api';
import { formatDateTime, formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { DashboardSection, EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';

const sampleSightings = (reportId: string): LostFoundSightingRow[] => [
  {
    id: 'demo-sighting-1',
    report_id: reportId,
    reporter_user_id: null,
    message: 'গলির মোড়ে দেখেছি / Seen at the corner of the lane',
    location_text: 'Dhanmondi 27',
    photos: [],
    contact_phone: '+8801700000009',
    contact_shared: false,
    created_at: new Date(Date.now() - 3_600_000).toISOString(),
  },
];

/** What others saw of the animal in this lost or found report. Only its reporter gets any rows. */
export function ReportSightings({ reportId, title }: { reportId: string; title?: string }) {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const [sightings, setSightings, loadState] = useLiveData<LostFoundSightingRow[]>(
    (client) => getReportSightings(client, reportId),
    { empty: [], sample: () => sampleSightings(reportId), deps: [reportId] }
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function share(id: string) {
    setBusy(true);
    setFailed(false);
    try {
      if (isLive) await shareSightingContact(supabase, id);
      setSightings((prev) => prev.map((s) => (s.id === id ? { ...s, contact_shared: true } : s)));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardSection title={title ?? t('rescue:sightings.title')}>
      <LoadGate state={loadState}>
        {sightings.length === 0 ? (
          <EmptyState title={t('rescue:sightings.empty')} />
        ) : (
          <ul className="space-y-3">
            {sightings.map((sighting) => (
              <li key={sighting.id}>
                <Card className="p-4 border-stroke-subtle space-y-2">
                  <p className="whitespace-pre-line break-words text-base text-content-primary">
                    {sighting.message}
                  </p>
                  {sighting.location_text && (
                    <p className="break-words text-sm text-content-secondary">
                      {t('rescue:sightings.place', { place: sighting.location_text })}
                    </p>
                  )}
                  <p className="text-sm text-content-secondary">
                    {formatDateTime(sighting.created_at, locale)}
                  </p>
                  {!!sighting.photos?.length && (
                    <ul className="grid grid-cols-3 gap-2">
                      {sighting.photos.map((src, index) => (
                        <li key={src}>
                          <img
                            src={src}
                            alt={t('rescue:sightings.photo', {
                              number: formatNumber(index + 1, locale),
                            })}
                            className="aspect-square w-full rounded-xl object-cover"
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    {sighting.contact_phone ? (
                      <a
                        href={`tel:${sighting.contact_phone}`}
                        className="inline-flex min-h-[48px] items-center font-semibold text-accent underline"
                      >
                        {t('rescue:sightings.call', { phone: sighting.contact_phone })}
                      </a>
                    ) : (
                      <span className="text-sm text-content-secondary">
                        {t('rescue:sightings.noPhone')}
                      </span>
                    )}
                    {sighting.contact_shared ? (
                      <span className="text-sm font-semibold text-content-primary">
                        {t('rescue:sightings.shared')}
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => share(sighting.id)}
                      >
                        {t('rescue:sightings.share')}
                      </Button>
                    )}
                  </div>
                  {!sighting.contact_shared && (
                    <p className="text-sm text-content-secondary">
                      {t('rescue:sightings.shareText')}
                    </p>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </LoadGate>
      {failed && (
        <p role="alert" className="text-base text-danger">
          {t('rescue:sightings.failed')}
        </p>
      )}
    </DashboardSection>
  );
}
