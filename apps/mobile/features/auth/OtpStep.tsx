import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import type { AuthApiResponse } from '@pranora/api';
import { formatNumber, toAsciiDigits, useLocale } from '@pranora/i18n';
import { AUTH_CODE_MAX_LENGTH, authCodeSchema } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';
import { authApi } from '../../lib/auth-api';
import { useTheme } from '../theme/theme';
import { AuthButton, AuthField, AuthScreen } from './AuthForm';

interface OtpStepProps {
  /** Response that asked for the code. */
  sent: AuthApiResponse;
  password: string;
  fullName?: string;
  email?: string;
  onBack: () => void;
}

/** Asks for the emailed code. A correct code opens the account and signs the user in. */
export function OtpStep({ sent, password, fullName, email, onBack }: OtpStepProps) {
  const { locale, t } = useLocale();
  const { colors } = useTheme();
  const { startSession } = useSession();
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState(sent.devOtp);
  const [seconds, setSeconds] = useState(sent.retryAfter ?? 60);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = sent.phone ?? '';
  const address = sent.email ?? email;

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setIsLoading(true);
    try {
      await action();
    } catch {
      setError(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = () => {
    if (!authCodeSchema.safeParse(code).success) {
      setError(t('auth:otp.invalid'));
      return;
    }
    void run(async () => {
      const res = await authApi().verifyOtp({ phone, code, password, fullName, email: address }, locale);
      if (!res.success) {
        setError(res.error ?? t('auth:networkError'));
        return;
      }
      // The login and sign up screens open the next screen once signed in
      await startSession(res);
    });
  };

  const handleResend = () =>
    run(async () => {
      const res = await authApi().resendOtp({ phone, email: address, password }, locale);
      if (res.retryAfter) setSeconds(res.retryAfter);
      if (!res.success) {
        setError(res.error ?? t('auth:networkError'));
        return;
      }
      setCode('');
      setDevOtp(res.devOtp);
    });

  return (
    <AuthScreen title={t('auth:otp.title')} subtitle={t('auth:otp.subtitle', { address: address ?? phone })} error={error}>
      {devOtp && (
        <Text style={[styles.notice, { color: colors.noticeText, backgroundColor: colors.noticeSoft }]}>
          {t('auth:otp.devHint', { code: devOtp })}
        </Text>
      )}
      <AuthField
        label={t('auth:otp.label')}
        placeholder="••••••"
        value={code}
        onChangeText={(value) => {
          setCode(toAsciiDigits(value).replace(/\D/g, ''));
          setError(null);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={AUTH_CODE_MAX_LENGTH}
        autoFocus
        onSubmitEditing={handleVerify}
        style={styles.code}
      />
      <AuthButton
        label={t('auth:otp.verify')}
        loadingLabel={t('auth:otp.verifying')}
        loading={isLoading}
        onPress={handleVerify}
      />
      {seconds > 0 ? (
        <Text style={[styles.small, { color: colors.textSecondary }]}>{t('auth:otp.resendIn', { seconds: formatNumber(seconds, locale) })}</Text>
      ) : (
        <TouchableOpacity onPress={handleResend} disabled={isLoading} accessibilityRole="button" hitSlop={8}>
          <Text style={[styles.small, styles.bold, { color: colors.accent }]}>{t('auth:otp.resend')}</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity onPress={onBack} accessibilityRole="button" hitSlop={8}>
        <Text style={[styles.small, { color: colors.textSecondary }]}>{t('auth:otp.back')}</Text>
      </TouchableOpacity>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  notice: { fontSize: 12, lineHeight: 19, padding: 12, borderRadius: 12, overflow: 'hidden' },
  code: { textAlign: 'center', fontSize: 22, fontWeight: '700', letterSpacing: 8 },
  small: { fontSize: 13, lineHeight: 20, textAlign: 'center' },
  bold: { fontWeight: '600' },
});
