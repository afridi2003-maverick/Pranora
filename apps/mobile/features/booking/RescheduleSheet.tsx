import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { getAvailableSlots, type AvailableSlotsResponse, type BookingDetails } from '@pranora/api';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { formatVisitDay, formatVisitHour, toDhakaDate } from '../../lib/booking';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from './ChoiceChip';

const DAY = 86_400_000;
const DAYS_AHEAD = 14;

interface RescheduleSheetProps {
  booking: BookingDetails;
  onClose: () => void;
  onConfirm: (change: { startsAt: string; serialNo?: number; reason?: string }) => Promise<{ error?: string }>;
}

/** Offers only times the clinic really has free. */
export function RescheduleSheet({ booking, onClose, onConfirm }: RescheduleSheetProps) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [days] = useState(() => Array.from({ length: DAYS_AHEAD }, (_, i) => toDhakaDate(Date.now() + i * DAY)));
  const [date, setDate] = useState(days[1]!);
  const [chosenTime, setChosenTime] = useState<string>();
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  const [availability, state] = useLiveData<AvailableSlotsResponse | null>(
    (client) =>
      getAvailableSlots(client, { locationId: booking.locationId, vetId: booking.vetId || undefined, date }),
    { empty: null, sample: null, deps: [date] }
  );

  const freeSlots = (availability?.slots ?? []).filter(
    (slot) => slot.isAvailable && new Date(slot.startsAt).getTime() > Date.now()
  );
  const nextSerial = availability?.serials?.find((serial) => serial.isAvailable);
  const choice =
    booking.type === 'serial'
      ? nextSerial && { startsAt: nextSerial.sessionStart, serialNo: nextSerial.serialNo }
      : // The time can be taken while the sheet is open
        freeSlots.some((slot) => slot.startsAt === chosenTime) && { startsAt: chosenTime! };

  const confirm = async () => {
    if (!choice) return;
    setIsSaving(true);
    const result = await onConfirm({ ...choice, reason: reason.trim() || undefined });
    setIsSaving(false);
    if (!result.error) return onClose();
    setError(result.error);
    state.retry();
  };

  const message = { ...typography.body, color: colors.textMuted };

  return (
    <AppBottomSheet
      visible
      onClose={onClose}
      title={t('booking:reschedule.title')}
      subtitle={t('booking:details.rescheduleNote')}
    >
      <Text style={{ ...typography.body, fontWeight: '700', color: colors.text }}>{t('booking:selectDate')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {days.map((day) => (
          <ChoiceChip
            key={day}
            label={formatVisitDay(`${day}T12:00:00+06:00`, locale)}
            isSelected={day === date}
            onPress={() => {
              setDate(day);
              setChosenTime(undefined);
              setError(undefined);
            }}
          />
        ))}
      </ScrollView>

      <Text style={{ ...typography.body, fontWeight: '700', color: colors.text }}>{t('booking:selectSlot')}</Text>
      {state.status === 'loading' ? (
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('booking:slots.loading')} />
      ) : state.status === 'error' ? (
        <>
          <Text style={message}>{t('booking:errors.slotsFailed')}</Text>
          <AppButton title={t('common:load.retry')} variant="outline" onPress={state.retry} />
        </>
      ) : booking.type === 'serial' && nextSerial ? (
        <Text style={message}>{t('booking:reschedule.serialNotice', { serial: nextSerial.serialNo })}</Text>
      ) : booking.type !== 'serial' && freeSlots.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {freeSlots.map((slot) => (
            <ChoiceChip
              key={slot.startsAt}
              label={formatVisitHour(slot.startsAt, locale)}
              isSelected={slot.startsAt === chosenTime}
              onPress={() => setChosenTime(slot.startsAt)}
            />
          ))}
        </View>
      ) : (
        <Text style={message}>{t(availability?.isClosed ? 'booking:slots.closed' : 'booking:slots.noSlots')}</Text>
      )}

      <AppTextField label={t('booking:reschedule.reasonLabel')} value={reason} onChangeText={setReason} />
      {!!error && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
          {error}
        </Text>
      )}
      <AppButton title={t('booking:reschedule.confirm')} disabled={!choice} loading={isSaving} onPress={confirm} />
    </AppBottomSheet>
  );
}
