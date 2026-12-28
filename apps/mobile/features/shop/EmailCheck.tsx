import React from 'react';
import { Text } from 'react-native';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import type { GuestOrderProof } from '@pranora/validation';
import { AppButton, AppTextField } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';

interface EmailCheckProps {
  value: GuestOrderProof;
  onChange: (value: GuestOrderProof) => void;
  /** Seconds until another code can be sent. */
  wait: number;
  isBusy: boolean;
  onResend: () => void;
  error?: string;
}

/** Asks a guest for the code that was sent to their email address. */
export function EmailCheck({ value, onChange, wait, isBusy, onResend, error }: EmailCheckProps) {
  const { t, locale } = useLocale();
  const { colors, typography } = useTheme();
  return (
    <>
      <Text style={{ ...typography.body, color: colors.text }}>
        {t('services:shop.guest.codeSent', { email: value.email })}
      </Text>
      <AppTextField
        label={t('services:shop.guest.code')}
        value={value.code}
        onChangeText={(code) => onChange({ ...value, code: toAsciiDigits(code).replace(/\D/g, '').slice(0, 6) })}
        keyboardType="number-pad"
        maxLength={6}
        error={error}
      />
      <Text style={{ ...typography.body, color: colors.textMuted }}>{t('services:shop.guest.checkSpam')}</Text>
      <AppButton
        title={
          wait > 0
            ? t('services:shop.guest.resendIn', { seconds: formatNumber(wait, locale) })
            : t('services:shop.guest.resend')
        }
        variant="outline"
        disabled={isBusy || wait > 0}
        onPress={onResend}
      />
    </>
  );
}
