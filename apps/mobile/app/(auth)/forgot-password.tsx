import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { useLocale } from '@pranora/i18n';
import { forgotPasswordSchema } from '@pranora/validation';
import { AuthButton, AuthField, AuthFooterLink, AuthScreen } from '../../features/auth/AuthForm';
import { authApi } from '../../lib/auth-api';
import { Phone } from '../../lib/icons';

/** The emailed link opens the web page where the new password is chosen. */
export default function MobileForgotPasswordScreen() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    if (!forgotPasswordSchema.safeParse({ identifier }).success) {
      setError(t('auth:login.identifierInvalid'));
      return;
    }
    setIsLoading(true);
    try {
      const res = await authApi().forgotPassword(identifier, locale);
      if (res.success) setSent(true);
      else setError(res.error ?? t('auth:networkError'));
    } catch {
      setError(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthScreen
      title={t('auth:forgot.title')}
      subtitle={t('auth:forgot.subtitle')}
      error={error}
      notice={sent ? t('auth:forgot.sent') : undefined}
    >
      {!sent && (
        <>
          <AuthField
            label={t('auth:login.identifierLabel')}
            icon={Phone}
            placeholder={t('auth:login.identifierPlaceholder')}
            value={identifier}
            onChangeText={(value) => {
              setIdentifier(value);
              setError(null);
            }}
            autoCapitalize="none"
            autoComplete="username"
            onSubmitEditing={handleSubmit}
          />
          <AuthButton
            label={t('auth:forgot.submit')}
            loadingLabel={t('auth:forgot.submitting')}
            loading={isLoading}
            onPress={handleSubmit}
          />
        </>
      )}
      <AuthFooterLink text="" link={t('auth:forgot.back')} onPress={() => router.replace('/login' as never)} />
    </AuthScreen>
  );
}
