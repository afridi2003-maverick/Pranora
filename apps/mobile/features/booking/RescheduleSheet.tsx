import React, { useState } from 'react';
import { Text } from 'react-native';
import { useLocale } from '@pranora/i18n';
import type { BookingDetails } from '@pranora/api';
import { AppBottomSheet, AppButton, AppTextField } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
import { useVisitTime, VisitTimePicker } from './VisitTimePicker';

interface RescheduleSheetProps {
  booking: BookingDetails;
  onClose: () => void;
  onConfirm: (change: { startsAt: string; serialNo?: number; reason?: string }) => Promise<{ error?: string }>;
}

export function RescheduleSheet({ booking, onClose, onConfirm }: RescheduleSheetProps) {
  const { t } = useLocale();
  const { colors, typography } = useTheme();
  const time = useVisitTime({ locationId: booking.locationId, vetId: booking.vetId, type: booking.type });
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string>();

  const confirm = async () => {
    if (!time.choice) return;
    const { startsAt, serialNo } = time.choice;
    setIsSaving(true);
    const result = await onConfirm({ startsAt, serialNo, reason: reason.trim() || undefined });
    setIsSaving(false);
    if (!result.error) return onClose();
    setError(result.error);
    time.state.retry();
  };

  return (
    <AppBottomSheet
      visible
      onClose={onClose}
      title={t('booking:reschedule.title')}
      subtitle={t('booking:details.rescheduleNote')}
    >
      <VisitTimePicker time={time} />
      <AppTextField label={t('booking:reschedule.reasonLabel')} value={reason} onChangeText={setReason} />
      {!!error && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
          {error}
        </Text>
      )}
      <AppButton title={t('booking:reschedule.confirm')} disabled={!time.choice} loading={isSaving} onPress={confirm} />
    </AppBottomSheet>
  );
}
