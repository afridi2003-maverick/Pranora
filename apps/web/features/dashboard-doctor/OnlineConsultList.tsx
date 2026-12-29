'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatCurrency, formatTime, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import {
  acceptConsultation,
  acceptErrorKey,
  consultAcceptState,
  canJoinVisitCall,
  listDoctorOnlineConsults,
  type DoctorOnlineConsult,
  type Page,
} from '@pranora/api';
import { EmptyState } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { useSession } from '../../hooks/useSession';
import { useStepBack } from '../../hooks/useStepBack';
import { formatDateTime } from '../../lib/booking';
import { acceptDemoConsult, demoWork } from '../../lib/demoWork';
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

const consultCallOpen = (status: DoctorOnlineConsult['status']) =>
  status === 'confirmed' || status === 'in_call';

/** Consultations booked with this vet. A waiting one can be accepted, and a confirmed one can be joined around its time. */
export function OnlineConsultList({ vetId }: { vetId: string }) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const now = useNow();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [{ items, hasMore }, , loadState] = useLiveData<Page<DoctorOnlineConsult>>(
    (client) => listDoctorOnlineConsults(client, vetId, { page }),
    {
      empty: { items: [], hasMore: false },
      sample: () => ({ items: demoWork().consults, hasMore: false }),
      deps: [vetId, page],
    }
  );
  useStepBack(loadState.status, items.length, page, setPage);

  const accept = async (consult: DoctorOnlineConsult) => {
    setBusyId(consult.id);
    try {
      if (isLive) await acceptConsultation(supabase, consult.id);
      else acceptDemoConsult(consult.id);
      showToast({ type: 'success', message: t('dash-work:doctor.accept.done') });
    } catch (err) {
      showToast({
        type: 'warning',
        message: t(`dash-work:doctor.accept.errors.${acceptErrorKey(err)}`),
      });
    } finally {
      setBusyId(null);
      loadState.reload();
    }
  };

  return (
    <LoadGate state={loadState}>
      {items.length === 0 ? (
        <EmptyState title={t('dash-work:doctor.empty.consults')} />
      ) : (
        <ul className="space-y-3">
          {items.map((consult) => (
            <li key={consult.id}>
              <Card className="p-4 border-stroke-subtle flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-40 text-base">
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
                {consultAcceptState(consult, now) === 'paying' && consult.onlinePaymentUntil && (
                  <p className="w-full text-sm text-content-secondary">
                    {t('dash-work:doctor.accept.paying', {
                      time: formatTime(consult.onlinePaymentUntil, locale),
                    })}
                  </p>
                )}
                {consultAcceptState(consult, now) === 'open' && (
                  <div className="w-full space-y-3">
                    <p className="text-sm text-content-secondary">
                      {t('dash-work:doctor.accept.hint', {
                        amount: formatCurrency(consult.feeBdt, locale),
                      })}
                    </p>
                    <Button
                      className="min-h-[48px]"
                      disabled={busyId !== null}
                      onClick={() => accept(consult)}
                    >
                      {t('dash-work:doctor.accept.action')}
                      <span className="sr-only">: {consult.petName}</span>
                    </Button>
                  </div>
                )}
                {consultCallOpen(consult.status) && consult.paymentStatus === 'pending' && (
                  <p className="w-full text-sm text-content-primary">
                    {t('dash-work:doctor.accept.feeOwed', {
                      amount: formatCurrency(consult.feeBdt, locale),
                    })}
                  </p>
                )}
                {consultCallOpen(consult.status) &&
                  (canJoinVisitCall(
                    { type: 'online', status: 'confirmed', startsAt: consult.scheduledAt },
                    now
                  ) ? (
                    <Link
                      href={`/${locale}/calls/room?consult=${consult.id}`}
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-pill bg-btn-primary px-5 font-medium text-btn-primary-text hover:opacity-90 sm:w-auto"
                    >
                      {t('calls:room.join')}
                      <span className="sr-only">: {consult.petName}</span>
                    </Link>
                  ) : (
                    <p className="w-full text-sm text-content-secondary">
                      {t('dash-work:doctor.joinHint')}
                    </p>
                  ))}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
    </LoadGate>
  );
}
