import React, { useState } from 'react';
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatCurrency, formatDuration, formatNumber, useLocale } from '@pranora/i18n';
import {
  bookingErrorKey,
  buildTelUrl,
  canJoinVisitCall,
  cancelBooking,
  checkCancellationCutoff,
  getBookingById,
  rescheduleBooking,
  type BookingDetails,
} from '@pranora/api';
import { LoadGate } from '../../components/LoadGate';
import { AppButton, AppCard, AppStateView } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useNow } from '../../hooks/useNow';
import { useSession } from '../../hooks/useSession';
import { formatVisitTime } from '../../lib/booking';
import { SAMPLE_BOOKINGS } from '../../lib/samples';
import { useTheme } from '../../theme/ThemeProvider';
import { JoinCallButton } from '../calls/JoinCallButton';
import { BookingReminders } from './BookingReminders';
import { BookingStatusChip } from './BookingStatusChip';
import { CancelSheet, cancelReasonText } from './CancelSheet';
import { RescheduleSheet } from './RescheduleSheet';

export function BookingDetailsScreen({ bookingId }: { bookingId: string }) {
  const { t, locale, isBangla } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const { user } = useSession();
  const router = useRouter();
  const now = useNow();
  const [sheet, setSheet] = useState<'cancel' | 'reschedule' | null>(null);

  const [booking, state] = useLiveData<BookingDetails | null>(
    async (client) => {
      const found = await getBookingById(client, bookingId);
      // Clinic staff can also read their clinic's bookings; this screen is for the person who booked
      return found?.ownerId === user?.id ? found : null;
    },
    { empty: null, sample: SAMPLE_BOOKINGS.find((b) => b.id === bookingId) ?? null, deps: [bookingId] }
  );

  if (!booking) {
    return (
      <LoadGate state={state}>
        <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.bg }}>
          <AppStateView
            icon="calendar"
            title={t('booking:details.notFound')}
            actionTitle={t('booking:actions.viewBookings')}
            onAction={() => router.navigate('/bookings' as never)}
          />
        </View>
      </LoadGate>
    );
  }

  const local = (bn?: string | null, en?: string | null) => (isBangla ? bn || en : en || bn);
  const cutoffHours = booking.cancelCutoffHours ?? 2;
  const cutoff = checkCancellationCutoff(booking.startsAt, cutoffHours);
  const isOpen = booking.status === 'pending' || booking.status === 'confirmed';
  const isCancelled = booking.status.startsWith('cancelled');
  const phone = booking.clinicPhone;

  const rows: [label: string, value: string | null | undefined][] = [
    [t('booking:summary.date'), formatVisitTime(booking.startsAt, locale)],
    [t('booking:summary.serial'), booking.serialNo == null ? null : `#${formatNumber(booking.serialNo, locale)}`],
    [t('booking:summary.service'), local(booking.serviceNameBn, booking.serviceNameEn)],
    [t('booking:summary.pet'), booking.petName],
    [t('booking:summary.problem'), booking.problemNote],
    [t('booking:payment.fee'), booking.price == null ? null : formatCurrency(booking.price, locale)],
    [t('booking:payment.method'), t(`booking:payment.${booking.paymentMethod}`)],
    [t('booking:details.payment'), booking.paymentStatus === 'paid' ? t('booking:payment.paid') : null],
    [t('booking:cancel.reasonLabel'), isCancelled ? cancelReasonText(booking.cancelReason, t) : null],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={state.refreshing} onRefresh={state.refresh} />}
      >
        <AppCard style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm }}>
            <Text style={{ ...typography.body, color: colors.textMuted }}>{booking.code}</Text>
            <BookingStatusChip status={booking.status} />
          </View>
          <Text accessibilityRole="header" style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>
            {local(booking.clinicNameBn, booking.clinicNameEn) || t('booking:summary.clinic')}
          </Text>
          {!!local(booking.clinicAddressBn, booking.clinicAddressEn) && (
            <Text style={{ ...typography.body, color: colors.textMuted }}>
              {local(booking.clinicAddressBn, booking.clinicAddressEn)}
            </Text>
          )}
          {!!phone && (
            <AppButton
              title={t('booking:details.call')}
              variant="outline"
              onPress={() => void Linking.openURL(buildTelUrl(phone)).catch(() => undefined)}
            />
          )}
        </AppCard>

        <AppCard style={{ gap: spacing.md }}>
          {rows.map(([label, value]) =>
            value ? (
              <View key={label}>
                <Text style={{ ...typography.caption, color: colors.textMuted }}>{label}</Text>
                <Text style={{ ...typography.body, color: colors.text }}>{value}</Text>
              </View>
            ) : null
          )}
        </AppCard>

        {canJoinVisitCall(booking, now) && <JoinCallButton kind="booking" id={booking.id} who={booking.petName} />}

        {isOpen && booking.startsAt && !cutoff.isPastAppointment && (
          <BookingReminders key={booking.startsAt} bookingId={booking.id} startsAt={booking.startsAt} />
        )}

        {isOpen && (
          <AppCard style={{ gap: spacing.md }}>
            <Text style={{ ...typography.body, color: cutoff.canModify ? colors.textMuted : colors.warning }}>
              {!cutoff.canModify
                ? t('booking:cancel.cutoffClosed', { hours: formatNumber(cutoffHours, locale) })
                : booking.startsAt
                  ? t('booking:cutoff.remaining', {
                      time: formatDuration(cutoff.minutesRemaining - cutoffHours * 60, locale),
                    })
                  : t('booking:cutoff.hint')}
            </Text>
            {cutoff.canModify && (
              <>
                <AppButton title={t('booking:reschedule.label')} variant="outline" onPress={() => setSheet('reschedule')} />
                <AppButton title={t('booking:cancel.label')} variant="danger" onPress={() => setSheet('cancel')} />
              </>
            )}
          </AppCard>
        )}
      </ScrollView>

      {sheet === 'cancel' && (
        <CancelSheet
          onClose={() => setSheet(null)}
          onConfirm={(reason) =>
            state.save(
              async (client) => {
                await cancelBooking(client, { bookingId: booking.id, reason });
              },
              (error) => t(`booking:errors.${bookingErrorKey(error, 'cancelFailed')}`)
            )
          }
        />
      )}
      {sheet === 'reschedule' && (
        <RescheduleSheet
          booking={booking}
          onClose={() => setSheet(null)}
          onConfirm={(change) =>
            state.save(
              async (client) => {
                await rescheduleBooking(client, { bookingId: booking.id, ...change });
              },
              (error) => t(`booking:errors.${bookingErrorKey(error, 'rescheduleFailed')}`)
            )
          }
        />
      )}
    </View>
  );
}
