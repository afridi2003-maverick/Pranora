import React, { useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import {
  getBookingReminders,
  scheduleBookingReminders,
  type BookingReminderItem,
  type ReminderWindow,
} from '@pranora/api';
import { AppButton, AppCard } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useTheme } from '../../theme/ThemeProvider';

const HOURS: Record<ReminderWindow, number> = { '24h': 24, '1h': 1 };

/** Both reminders are sent unless the person turns one off. */
export function BookingReminders({ bookingId, startsAt }: { bookingId: string; startsAt: string }) {
  const { t } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const [isSaving, setIsSaving] = useState(false);
  const [reminders, state] = useLiveData<BookingReminderItem[]>((client) => getBookingReminders(client, bookingId), {
    empty: [],
    sample: [],
    deps: [bookingId],
  });

  const isOn = (window: ReminderWindow) =>
    reminders.find((reminder) => reminder.reminderWindow === window)?.status !== 'cancelled';
  const isPast = (window: ReminderWindow) =>
    new Date(startsAt).getTime() - HOURS[window] * 3_600_000 <= Date.now();

  const change = async (window: ReminderWindow, value: boolean) => {
    setIsSaving(true);
    const { error } = await state.save(async (client) => {
      await scheduleBookingReminders(client, {
        bookingId,
        scheduledAt: new Date(startsAt).toISOString(),
        enable24h: window === '24h' ? value : isOn('24h'),
        enable1h: window === '1h' ? value : isOn('1h'),
        channel: 'both',
      });
    });
    setIsSaving(false);
    if (error) Alert.alert(error);
  };

  return (
    <AppCard style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.body, fontWeight: '700', color: colors.text }}>
        {t('booking:bookingReminders.title')}
      </Text>
      {state.status === 'error' ? (
        <>
          <Text style={{ ...typography.body, color: colors.textMuted }}>{t('common:load.failed')}</Text>
          <AppButton title={t('common:load.retry')} variant="outline" onPress={state.retry} />
        </>
      ) : (
        <>
          <Text style={{ ...typography.body, color: colors.textMuted }}>{t('booking:details.remindersNote')}</Text>
          {(['24h', '1h'] as const).map((window) => {
            const label = t(`booking:bookingReminders.window${window}`);
            return (
              <View
                key={window}
                style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <Text style={{ ...typography.body, color: isPast(window) ? colors.textDisabled : colors.text }}>
                  {label}
                </Text>
                <Switch
                  accessibilityLabel={label}
                  value={isOn(window) && !isPast(window)}
                  disabled={isSaving || state.status !== 'ready' || isPast(window)}
                  onValueChange={(value) => void change(window, value)}
                  trackColor={{ true: colors.accent, false: colors.borderStrong }}
                />
              </View>
            );
          })}
        </>
      )}
    </AppCard>
  );
}
