'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Card, Chip } from '@pranora/ui';
import { listDoctorOnlineConsults, type DoctorOnlineConsult, type Page } from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useLiveData } from '../../hooks/useLiveData';
import { formatDateTime } from '../../lib/booking';
import { demoWork } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';

const CHIP: Record<
  DoctorOnlineConsult['status'],
  'pending' | 'confirmed' | 'completed' | 'neutral'
> = {
  pending_payment: 'pending',
  confirmed: 'confirmed',
  in_call: 'confirmed',
  completed: 'completed',
  cancelled: 'neutral',
};

/** Read only: these bookings have no call room of their own yet. */
export function OnlineConsultList({ vetId }: { vetId: string }) {
  const { t, isBangla } = useLocale();
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, , loadState] = useLiveData<Page<DoctorOnlineConsult>>(
    (client) => listDoctorOnlineConsults(client, vetId, { page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => ({ items: demoWork().consults, hasMore: false }),
      deps: [vetId, page],
    }
  );

  return (
    <LoadGate state={loadState}>
      {items.length === 0 ? (
        <EmptyState title={t('dash-work:doctor.empty.consults')} />
      ) : (
        <ul className="space-y-3">
          {items.map((consult) => (
            <li key={consult.id}>
              <Card className="p-4 border-stroke-subtle flex items-start justify-between gap-3">
                <div className="min-w-0 text-base">
                  <h3 className="font-semibold text-content-primary break-words">
                    {consult.petName ?? t('dash-work:doctor.unknownPet')}
                  </h3>
                  <p className="text-content-primary">
                    {formatDateTime(consult.scheduledAt, isBangla)}
                  </p>
                  <p className="text-content-secondary break-words">{consult.complaint}</p>
                </div>
                <Chip
                  variant="status"
                  statusType={CHIP[consult.status]}
                  label={t(`dash-work:doctor.consultStatus.${consult.status}`)}
                  className="shrink-0"
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
    </LoadGate>
  );
}
