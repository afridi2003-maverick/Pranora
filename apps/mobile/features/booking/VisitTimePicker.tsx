import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { formatNumber, useLocale } from '@pranora/i18n';
import { getAvailableSlots, type AvailableSlotsResponse } from '@pranora/api';
import { AppButton } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { formatVisitDay, formatVisitHour, toDhakaDate } from '../../lib/booking';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from './ChoiceChip';

const DAY = 86_400_000;
const DAYS_AHEAD = 14;

interface VisitTimeOptions {
  locationId: string;
  vetId?: string | null;
  /** Left out for a new booking: the clinic's schedule decides. */
  type?: string;
  initialDate?: string;
}

/** Offers only times the clinic really has free. `choice` is empty until one is picked. */
export function useVisitTime({ locationId, vetId, type, initialDate }: VisitTimeOptions) {
  const [days] = useState(() => Array.from({ length: DAYS_AHEAD }, (_, i) => toDhakaDate(Date.now() + i * DAY)));
  const [date, setDate] = useState(initialDate && days.includes(initialDate) ? initialDate : days[0]!);
  const [chosenTime, setChosenTime] = useState<string>();

  const [availability, state] = useLiveData<AvailableSlotsResponse | null>(
    async (client) => (locationId ? getAvailableSlots(client, { locationId, vetId: vetId || undefined, date }) : null),
    { empty: null, sample: null, deps: [locationId, vetId, date] }
  );

  const isSerial = (type ?? availability?.mode) === 'serial';
  const isAhead = (time: string) => new Date(time).getTime() > Date.now();
  const freeSlots = (availability?.slots ?? []).filter((slot) => slot.isAvailable && isAhead(slot.startsAt));
  const nextSerial = availability?.serials?.find((serial) => serial.isAvailable && isAhead(serial.sessionEnd));
  // A chosen time can be taken by someone else while the screen is open
  const freeTime = freeSlots.find((slot) => slot.startsAt === chosenTime)?.startsAt;
  const choice = isSerial
    ? nextSerial && { type: 'serial' as const, startsAt: nextSerial.sessionStart, serialNo: nextSerial.serialNo }
    : freeTime
      ? { type: 'slot' as const, startsAt: freeTime, serialNo: undefined }
      : undefined;

  return {
    days,
    date,
    setDate: (day: string) => {
      setDate(day);
      setChosenTime(undefined);
    },
    chosenTime,
    setChosenTime,
    isClosed: Boolean(availability?.isClosed),
    isSerial,
    freeSlots,
    nextSerial,
    choice,
    state,
  };
}

export function VisitTimePicker({ time }: { time: ReturnType<typeof useVisitTime> }) {
  const { t, locale } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const heading = { ...typography.body, fontWeight: '700' as const, color: colors.text };
  const message = { ...typography.body, color: colors.textMuted };

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={heading}>{t('booking:selectDate')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {time.days.map((day) => (
          <ChoiceChip
            key={day}
            label={formatVisitDay(`${day}T12:00:00+06:00`, locale)}
            isSelected={day === time.date}
            onPress={() => time.setDate(day)}
          />
        ))}
      </ScrollView>

      <Text style={heading}>{t(time.isSerial ? 'booking:summary.serial' : 'booking:selectSlot')}</Text>
      {time.state.status === 'loading' ? (
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('booking:slots.loading')} />
      ) : time.state.status === 'error' ? (
        <>
          <Text style={message}>{t('booking:errors.slotsFailed')}</Text>
          <AppButton title={t('common:load.retry')} variant="outline" onPress={time.state.retry} />
        </>
      ) : time.isSerial && time.nextSerial ? (
        <>
          <Text style={message}>
            {t('booking:slots.session', {
              start: formatVisitHour(time.nextSerial.sessionStart, locale),
              end: formatVisitHour(time.nextSerial.sessionEnd, locale),
            })}
          </Text>
          <Text style={message}>
            {t('booking:slots.nextSerial', { serial: formatNumber(time.nextSerial.serialNo, locale) })}
          </Text>
        </>
      ) : !time.isSerial && time.freeSlots.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {time.freeSlots.map((slot) => (
            <ChoiceChip
              key={slot.startsAt}
              label={formatVisitHour(slot.startsAt, locale)}
              isSelected={slot.startsAt === time.chosenTime}
              onPress={() => time.setChosenTime(slot.startsAt)}
            />
          ))}
        </View>
      ) : (
        <Text style={message}>{t(time.isClosed ? 'booking:slots.closed' : 'booking:slots.noSlots')}</Text>
      )}
    </View>
  );
}
