'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';
import { canJoinVisitCall, type OnlineConsultation } from '@pranora/api';
import { useToast } from '../../components/ToastProvider';
import type { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { formatDateTime } from '../../lib/booking';

const CHIP: Record<
  OnlineConsultation['status'],
  'pending' | 'confirmed' | 'completed' | 'neutral'
> = {
  pending_payment: 'pending',
  confirmed: 'confirmed',
  in_call: 'confirmed',
  completed: 'completed',
  cancelled: 'neutral',
};

interface ConsultCardProps {
  consult: OnlineConsultation;
  payment: ReturnType<typeof useOnlinePayment>;
  now: number;
}

/** One of the owner's consultations, with the next thing to do: wait, pay, or join. */
export function ConsultCard({ consult, payment, now }: ConsultCardProps) {
  const { t, locale, isBangla } = useLocale();
  const { showToast } = useToast();
  const [opening, setOpening] = useState(false);
  const vetName = (!isBangla && consult.vetNameEn) || consult.vetName;
  const fee = formatCurrency(consult.feeBdt, locale);
  const isConfirmed = consult.status === 'confirmed' || consult.status === 'in_call';
  const canJoin =
    isConfirmed &&
    canJoinVisitCall({ type: 'online', status: 'confirmed', startsAt: consult.scheduledAt }, now);
  const isUpcoming = new Date(consult.scheduledAt).getTime() > now;

  const pay = async () => {
    setOpening(true);
    try {
      await payment.pay({ consultationId: consult.id }, 'card');
    } catch {
      showToast({ type: 'warning', message: t('booking:online.startFailed') });
      setOpening(false);
    }
  };

  return (
    <Card className="space-y-3 border-stroke-subtle p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words font-semibold text-content-primary">
            {vetName || t('booking:consult.callName')}
          </h3>
          <p className="text-sm text-content-primary">
            {formatDateTime(consult.scheduledAt, isBangla)}
          </p>
          <p className="break-words text-sm text-content-secondary">
            {[
              t(consult.callMode === 'video' ? 'calls:room.titleVideo' : 'calls:room.titleAudio'),
              consult.petName,
              fee,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="break-words text-sm text-content-secondary">{consult.chiefComplaint}</p>
        </div>
        <Chip
          variant="status"
          statusType={CHIP[consult.status]}
          label={t(`dash-work:doctor.consultStatus.${consult.status}`)}
          className="shrink-0"
        />
      </div>

      {consult.status === 'pending_payment' && isUpcoming && (
        <>
          <p className="text-sm text-content-secondary">
            {payment.available
              ? t('booking:consult.awaitingPayment')
              : t('booking:consult.awaitingVet', { amount: fee })}
          </p>
          {payment.available && (
            <Button disabled={opening} onClick={pay}>
              {opening ? t('booking:online.opening') : t('booking:consult.payNow', { amount: fee })}
            </Button>
          )}
        </>
      )}
      {isConfirmed && consult.paymentStatus === 'pending' && (
        <p className="text-sm text-content-primary">
          {t('booking:consult.payVet', { amount: fee })}
        </p>
      )}
      {canJoin && (
        <Link
          href={`/${locale}/calls/room?consult=${consult.id}`}
          className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-btn-primary px-6 font-medium text-btn-primary-text hover:opacity-90"
        >
          {t('calls:room.join')}
          <span className="sr-only">: {vetName}</span>
        </Link>
      )}
      {isConfirmed && !canJoin && isUpcoming && (
        <p className="text-sm text-content-secondary">{t('calls:room.early')}</p>
      )}
    </Card>
  );
}
