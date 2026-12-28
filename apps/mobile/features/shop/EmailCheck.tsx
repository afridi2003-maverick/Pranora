import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { GUEST_ORDER_MESSAGES, GuestOrderError, sendGuestOrderCode } from '@pranora/api';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { GuestOrderProofSchema, type GuestOrderProof } from '@pranora/validation';
import { AppButton, AppTextField } from '../../components/ui';
import { apiBaseUrl } from '../../lib/auth-api';
import { useTheme } from '../../theme/ThemeProvider';

const RESEND_SECONDS = 60;

interface EmailCheckProps {
  value: GuestOrderProof;
  onChange: (value: GuestOrderProof) => void;
  /** Shown when the person tries to order without a code. */
  error?: string;
}

/** Asks a guest for an email address and the code that was sent to it. */
export function EmailCheck({ value, onChange, error }: EmailCheckProps) {
  const { t, locale } = useLocale();
  const { colors, typography } = useTheme();
  const [isSending, setIsSending] = useState(false);
  const [wait, setWait] = useState(0);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    const email = GuestOrderProofSchema.shape.email.safeParse(value.email);
    if (!email.success) {
      setProblem(t('services:shop.guest.emailNeeded'));
      return;
    }
    setProblem(undefined);
    setIsSending(true);
    try {
      const token = await sendGuestOrderCode(email.data, locale, apiBaseUrl());
      onChange({ email: email.data, code: '', token });
      setWait(RESEND_SECONDS);
    } catch (err) {
      setProblem(t(GUEST_ORDER_MESSAGES[err instanceof GuestOrderError ? err.code : 'failed']));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <AppTextField
        label={t('services:shop.guest.email')}
        value={value.email}
        // A code belongs to one address
        onChangeText={(email) => onChange({ email, code: '', token: '' })}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        maxLength={254}
        error={problem ?? (value.token ? undefined : error)}
      />
      <Text style={{ ...typography.body, color: colors.textMuted }}>{t('services:shop.guest.emailWhy')}</Text>
      <AppButton
        title={
          wait > 0
            ? t('services:shop.guest.resendIn', { seconds: formatNumber(wait, locale) })
            : t(`services:shop.guest.${value.token ? 'resend' : 'sendCode'}`)
        }
        variant="outline"
        loading={isSending}
        disabled={wait > 0}
        onPress={() => void send()}
      />
      {!!value.token && (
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
        </>
      )}
    </>
  );
}
