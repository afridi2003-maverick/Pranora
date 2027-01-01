import React, { useState } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { canJoinVisitCall, checkCancellationCutoff } from '@pranora/api';
import { formatCurrency, useLocale } from '@pranora/i18n';
import { ListRow, TextLink } from '../../components/dashboard';
import type { useOnlinePayment } from '../../hooks/useOnlinePayment';
import { formatVisitTime } from '../../lib/booking';
import { Btn, type StatusTone } from '../payments/kit';
import { canBePaid, type BookingItem } from './ownerData';

const STATUS: Record<string, { key: string; tone: StatusTone }> = {
  pending: { key: 'pending', tone: 'pending' },
  confirmed: { key: 'confirmed', tone: 'confirmed' },
  in_progress: { key: 'inProgress', tone: 'confirmed' },
};

interface OwnerBookingRowProps {
  booking: BookingItem;
  now: number;
  payment: ReturnType<typeof useOnlinePayment>;
}

/** A coming visit, with what can be done about it now. */
export function OwnerBookingRow({ booking, now, payment }: OwnerBookingRowProps) {
  const { t, locale, isBangla } = useLocale();
  const router = useRouter();
  const [opening, setOpening] = useState(false);

  const name = (n?: { name_en: string | null; name_bn: string | null } | null) =>
    (isBangla && n?.name_bn) || n?.name_en;
  const status = STATUS[booking.status];
  const canJoin = canJoinVisitCall(
    { type: booking.type, status: booking.status, startsAt: booking.starts_at },
    now
  );
  const canPay = payment.available && canBePaid(booking);
  const canChange =
    booking.status !== 'in_progress' &&
    checkCancellationCutoff(booking.starts_at, booking.location?.cancel_cutoff_hours ?? 2)
      .canModify;
  const open = () => router.push(`/bookings/${booking.id}` as never);

  const pay = async () => {
    setOpening(true);
    try {
      await payment.pay({ bookingId: booking.id });
    } catch {
      Alert.alert(t('booking:online.startFailed'));
    } finally {
      setOpening(false);
    }
  };

  return (
    <ListRow
      icon="calendar-check"
      title={name(booking.location) || booking.code}
      detail={[
        booking.starts_at
          ? formatVisitTime(booking.starts_at, locale)
          : t('dash-consumer:bookings.noTime'),
        name(booking.provider_service?.service),
        booking.pet?.name,
        booking.price ? formatCurrency(Number(booking.price), locale) : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      badge={status && { label: t(`booking:status.${status.key}`), tone: status.tone }}
      onPress={open}
      actions={
        (canJoin || canPay || canChange) && (
          <>
            {canJoin && (
              <TextLink
                label={t('calls:room.join')}
                about={booking.code}
                onPress={() => router.navigate(`/calls/room?booking=${booking.id}` as never)}
              />
            )}
            {canPay && (
              <Btn
                label={t(opening ? 'booking:online.opening' : 'dash-consumer:bookings.payNow')}
                disabled={opening}
                onPress={() => void pay()}
              />
            )}
            {canChange && (
              <TextLink
                label={t('dash-consumer:bookings.change')}
                about={booking.code}
                onPress={open}
              />
            )}
          </>
        )
      }
    />
  );
}
