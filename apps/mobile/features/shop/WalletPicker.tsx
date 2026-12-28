import React from 'react';
import { Text, View } from 'react-native';
import { useLocale } from '@pranora/i18n';
import { ONLINE_METHODS, type OnlineMethod } from '@pranora/validation';
import { useTheme } from '../../theme/ThemeProvider';
import { ChoiceChip } from '../booking/ChoiceChip';

interface WalletPickerProps {
  value: OnlineMethod;
  onChange: (method: OnlineMethod) => void;
}

/** bKash, Nagad, Rocket or a card. The payment itself happens on the gateway's page. */
export function WalletPicker({ value, onChange }: WalletPickerProps) {
  const { t } = useLocale();
  const { colors, spacing, typography } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
      <Text style={{ ...typography.h3, color: colors.text }}>{t('services:shop.payWith')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {ONLINE_METHODS.map((method) => (
          <ChoiceChip
            key={method}
            label={t(`booking:payment.${method}`)}
            isSelected={value === method}
            onPress={() => onChange(method)}
          />
        ))}
      </View>
    </View>
  );
}
