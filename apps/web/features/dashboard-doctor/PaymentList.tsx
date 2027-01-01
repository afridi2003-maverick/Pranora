'use client';

import React, { useState } from 'react';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { Button, Chip, ConfirmModal } from '@pranora/ui';
import {
  bookingErrorKey,
  listDoctorPayments,
  recordCashPayment,
  type DoctorPayment,
  type Page,
} from '@pranora/api';
import { EmptyState, RecordCard } from '../../components/dashboard';
import { LoadGate } from '../../components/LoadGate';
import { useToast } from '../../components/ToastProvider';
import { useLiveData } from '../../hooks/useLiveData';
import { useSession } from '../../hooks/useSession';
import { formatDateTime } from '../../lib/booking';
import { changeDemoBooking, demoPayments } from '../../lib/demoWork';
import { PagerButtons } from '../provider/PagerButtons';
import type { DoctorPageContext } from './DoctorPage';

interface PaymentListProps extends Pick<DoctorPageContext, 'workplace' | 'version' | 'onChanged'> {
  pageSize?: number;
}

/** Which patient's finished visit brought in how much, and what is still owed. */
export function PaymentList({
  workplace,
  version,
  onChanged,
  pageSize = 20,
}: PaymentListProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const [page, setPage] = useState(0);
  const [collecting, setCollecting] = useState<DoctorPayment | null>(null);
  const [saving, setSaving] = useState(false);
  const [{ items, hasMore }, , loadState] = useLiveData<Page<DoctorPayment>>(
    (client) => listDoctorPayments(client, workplace, { page, pageSize }),
    {
      empty: { items: [], hasMore: false },
      sample: () => demoPayments({ page, pageSize }),
      deps: [workplace, page, version],
    }
  );

  async function collect(payment: DoctorPayment) {
    setSaving(true);
    try {
      if (isLive)
        await recordCashPayment(supabase, { bookingId: payment.id, amount: payment.amount });
      else changeDemoBooking(payment.id, { paymentStatus: 'paid', paymentMethod: 'cash' });
      showToast({ type: 'success', message: t('dash-work:doctor.bookings.cashDone') });
      onChanged();
    } catch (err) {
      showToast({
        type: 'warning',
        message: t(`booking:errors.${bookingErrorKey(err, 'updateFailed')}`),
      });
    } finally {
      setSaving(false);
      setCollecting(null);
    }
  }

  return (
    <LoadGate state={loadState}>
      {items.length === 0 ? (
        <EmptyState title={t('dash-work:doctor.payments.empty')} />
      ) : (
        <ul className="space-y-3">
          {items.map((payment) => (
            <li key={payment.id}>
              <RecordCard
                title={payment.ownerName || payment.petName || t('dash-work:doctor.unknownPet')}
                chip={
                  <Chip
                    variant="status"
                    statusType={payment.isPaid ? 'completed' : 'pending'}
                    label={t(`dash-work:doctor.payments.${payment.isPaid ? 'paid' : 'due'}`)}
                    className="shrink-0"
                  />
                }
                actions={
                  <>
                    <p className="text-lg font-bold tabular-nums text-content-primary">
                      {formatCurrency(payment.amount, locale)}
                    </p>
                    {!payment.isPaid && payment.kind === 'offline' && (
                      <Button variant="secondary" onClick={() => setCollecting(payment)}>
                        {t('dash-work:doctor.payments.collect')}
                        <span className="sr-only">: {payment.ownerName ?? payment.petName}</span>
                      </Button>
                    )}
                  </>
                }
              >
                <p className="break-words text-sm text-content-secondary">
                  {[
                    payment.petName,
                    t(`dash-work:doctor.patient.${payment.kind}`),
                    payment.at && formatDateTime(payment.at, isBangla),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {!payment.isPaid && payment.kind === 'online' && (
                  <p className="text-sm text-content-primary">
                    {t('dash-work:doctor.payments.direct')}
                  </p>
                )}
              </RecordCard>
            </li>
          ))}
        </ul>
      )}
      <PagerButtons page={page} hasMore={hasMore} onChange={setPage} />
      <ConfirmModal
        isOpen={Boolean(collecting)}
        onClose={() => setCollecting(null)}
        onConfirm={() => collecting && collect(collecting)}
        title={t('dash-work:doctor.bookings.cashTitle')}
        message={t('dash-work:doctor.payments.collectText', {
          amount: formatCurrency(collecting?.amount ?? 0, locale),
          owner: collecting?.ownerName ?? collecting?.petName ?? '',
        })}
        confirmLabel={t('dash-work:doctor.payments.collect')}
        cancelLabel={t('dash-work:doctor.actions.keep')}
        loading={saving}
      />
    </LoadGate>
  );
}
