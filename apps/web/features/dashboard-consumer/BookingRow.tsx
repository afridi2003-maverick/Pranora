'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { Button, CalendarCheck, type ChipProps } from '@pranora/ui';
import { canJoinVisitCall, checkCancellationCutoff } from '@pranora/api';
import { IconTile } from '../../components/dashboard';
import { useToast } from '../../components/ToastProvider';
import type { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { formatDateTime } from '../../lib/booking';
import { canBePaid } from './findAttention';
import type { BookingType } from '@pranora/api';
import type { BookingItem } from './data';
import { actionLinkClass, Row } from './ListSection';

const STATUS: Record<string, { key: string; tone: ChipProps['statusType'] }> = {
  pending: { key: 'pending', tone: 'pending' },
  confirmed: { key: 'confirmed', tone: 'confirmed' },
  in_progress: { key: 'inProgress', tone: 'confirmed' },
};

interface BookingRowProps {
  booking: BookingItem;
  payment: ReturnType<typeof useOnlinePayment>;
}

export function BookingRow({ booking, payment }: BookingRowProps) {
  const { t, locale, isBangla } = useLocale();
  const { showToast } = useToast();
  const [opening, setOpening] = useState(false);

  const name = (n?: { name_en: string | null; name_bn: string | null } | null) =>
    (isBangla && n?.name_bn) || n?.name_en;
  const status = STATUS[booking.status];
  const canChange =
    booking.status !== 'in_progress' &&
    checkCancellationCutoff(booking.starts_at, booking.location?.cancel_cutoff_hours ?? 2)
      .canModify;
  const showJoin = canJoinVisitCall({
    type: booking.type as BookingType,
    status: booking.status,
    startsAt: booking.starts_at,
  });
  const showPay = payment.available && canBePaid(booking);

  const pay = async () => {
    setOpening(true);
    try {
      await payment.pay({ bookingId: booking.id }, 'card');
    } catch {
      showToast({ type: 'warning', message: t('booking:online.startFailed') });
      setOpening(false);
    }
  };

  return (
    <Row
      icon={<IconTile Icon={CalendarCheck} />}
      title={name(booking.location) || booking.code}
      detail={[
        booking.starts_at
          ? formatDateTime(booking.starts_at, isBangla)
          : t('dash-consumer:bookings.noTime'),
        name(booking.provider_service?.service),
        booking.pet?.name,
        booking.price ? formatCurrency(Number(booking.price), locale) : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      badge={status && { label: t(`booking:status.${status.key}`), tone: status.tone }}
      actions={
        (showPay || canChange || showJoin) && (
          <>
            {showJoin && (
              <Link href={`/${locale}/calls/room?booking=${booking.id}`} className={actionLinkClass}>
                {t('calls:room.join')}
                <span className="sr-only">: {booking.code}</span>
              </Link>
            )}
            {showPay && (
              <Button size="sm" disabled={opening} onClick={pay}>
                {t(opening ? 'booking:online.opening' : 'dash-consumer:bookings.payNow')}
              </Button>
            )}
            {canChange && (
              <Link href={`/${locale}/bookings`} className={actionLinkClass}>
                {t('dash-consumer:bookings.change')}
                <span className="sr-only">: {booking.code}</span>
              </Link>
            )}
          </>
        )
      }
    />
  );
}
