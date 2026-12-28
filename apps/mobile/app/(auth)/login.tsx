import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SIGNIN_ROLES, signinPath, type AuthApiResponse, type SigninRole } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { loginSchema } from '@pranora/validation';
import { AuthButton, AuthField, AuthFooterLink, AuthScreen } from '../../features/auth/AuthForm';
import { OtpStep } from '../../features/auth/OtpStep';
import { Choices, Txt } from '../../features/payments/kit';
import { safeNext } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { authApi } from '../../lib/auth-api';
import { Lock, Phone } from '../../lib/icons';

export default function MobileLoginScreen() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { locale, t } = useLocale();
  const { isAuthenticated, startSession } = useSession();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  /** Null opens the dashboard used last. */
  const [role, setRole] = useState<SigninRole | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState<AuthApiResponse | null>(null);

  useEffect(() => {
    if (isAuthenticated) router.replace(signinPath(role, next ? safeNext(next) : null, '/') as never);
  }, [isAuthenticated, next, role, router]);

  const handleSubmit = async () => {
    setErrorMsg(null);
    const parsed = loginSchema.safeParse({ phone, password, locale });
    if (!parsed.success) {
      const invalid = new Set(parsed.error.issues.map((issue) => issue.path[0]));
      setFieldErrors({
        phone: invalid.has('phone') ? t('auth:signup.errors.phoneInvalid') : undefined,
        password: invalid.has('password') ? t('auth:login.passwordRequired') : undefined,
      });
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const res = await authApi().login(parsed.data, locale);
      if (res.otpRequired) setOtpSent(res);
      else if (!res.success) setErrorMsg(res.error ?? t('auth:networkError'));
      else await startSession(res);
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  if (otpSent) return <OtpStep sent={otpSent} password={password} onBack={() => setOtpSent(null)} />;

  return (
    <AuthScreen
      title={t('auth:login.title')}
      subtitle={t('auth:login.subtitle')}
      error={errorMsg}
      notice={next ? t('auth:login.needed') : undefined}
    >
      <Txt bold>{t('auth:login.roleLabel')}</Txt>
      <Choices
        options={[
          { id: 'last' as const, label: t('auth:login.roleLast') },
          ...SIGNIN_ROLES.map((id) => ({ id, label: t(`dash-core:roles.${id}`) })),
        ]}
        value={role ?? 'last'}
        onChange={(id) => setRole(id === 'last' ? null : id)}
      />
      <Txt size={13} tone="textSecondary">
        {t('auth:login.roleHint')}
      </Txt>
      <AuthField
        label={`${t('auth:signup.phoneLabel')} *`}
        icon={Phone}
        placeholder={t('auth:signup.phonePlaceholder')}
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setFieldErrors((prev) => ({ ...prev, phone: undefined }));
        }}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="username"
        error={fieldErrors.phone}
      />
      <AuthField
        label={`${t('auth:signup.passwordLabel')} *`}
        icon={Lock}
        password
        placeholder={t('auth:login.passwordPlaceholder')}
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setFieldErrors((prev) => ({ ...prev, password: undefined }));
        }}
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={handleSubmit}
        error={fieldErrors.password}
      />
      <AuthButton
        label={t('auth:login.submit')}
        loadingLabel={t('auth:login.submitting')}
        loading={isLoading}
        onPress={handleSubmit}
      />
      <AuthFooterLink text="" link={t('auth:login.forgot')} onPress={() => router.push('/forgot-password' as never)} />
      <AuthFooterLink
        text={t('auth:signup.noAccount')}
        link={t('auth:signup.goToSignup')}
        onPress={() => router.replace({ pathname: '/signup', params: next ? { next } : {} } as never)}
      />
    </AuthScreen>
  );
}
