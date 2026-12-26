import React from 'react';
import { Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import type { BookingDetails } from '@pranora/api';
import { useTheme } from '../../theme/ThemeProvider';

const LABELS: Record<BookingDetails['status'], string> = {
  pending: 'pending',
  confirmed: 'confirmed',
  in_progress: 'inProgress',
  completed: 'completed',
  cancelled_by_owner: 'cancelledByOwner',
  cancelled_by_provider: 'cancelledByProvider',
  no_show: 'noShow',
  expired: 'expired',
};

export function BookingStatusChip({ status }: { status: BookingDetails['status'] }) {
  const { t } = useLocale();
  const { colors, radius, typography } = useTheme();
  const [color, backgroundColor] =
    status === 'pending'
      ? [colors.warning, colors.warningSoft]
      : status === 'confirmed' || status === 'in_progress'
        ? [colors.accent, colors.accentSoft]
        : [colors.textMuted, colors.elevated];

  return (
    <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor }}>
      <Text style={{ ...typography.caption, color }}>{t(`booking:status.${LABELS[status]}`)}</Text>
    </View>
  );
}
