import React, { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { trackShopOrder } from '@pranora/api';
import { toAsciiDigits, useLocale } from '@pranora/i18n';
import { normalizeBdPhoneInput, TrackOrderSchema, type TrackedOrder } from '@pranora/validation';
import { AppButton, AppTextField } from '../../components/ui';
import { OrderHistoryCard } from '../../features/shop';
import { apiBaseUrl } from '../../lib/auth-api';
import { useTheme } from '../../theme/ThemeProvider';

/** Shows one order to whoever has its number and mobile number. No account is needed. */
export default function TrackOrderScreen() {
  const { t } = useLocale();
  const { colors, spacing, typography } = useTheme();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const find = async () => {
    setError(null);
    setOrder(null);
    const input = TrackOrderSchema.safeParse({ code, phone: normalizeBdPhoneInput(toAsciiDigits(phone)) });
    if (!input.success) {
      setError(t('services:shop.track.needed'));
      return;
    }
    setIsLoading(true);
    const result = await trackShopOrder(input.data, apiBaseUrl());
    setIsLoading(false);
    if ('order' in result) setOrder(result.order);
    else setError(t(`services:shop.track.${result.problem}`));
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={{ ...typography.body, color: colors.text }}>{t('services:shop.track.text')}</Text>
      <AppTextField
        label={t('services:shop.track.code')}
        placeholder="PR-ORD-261230-1A2B3C4D"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={40}
      />
      <AppTextField
        label={t('services:shop.phone')}
        placeholder="017XXXXXXXX"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      {!!error && (
        <Text accessibilityRole="alert" style={{ ...typography.body, color: colors.emergency }}>
          {error}
        </Text>
      )}
      <AppButton title={t('services:shop.track.find')} onPress={() => void find()} loading={isLoading} fullWidth />
      {order && <OrderHistoryCard key={order.id} order={order} />}
    </ScrollView>
  );
}
