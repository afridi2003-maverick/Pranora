import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { signinPath, type AuthApiResponse } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { emailSchema, loginSchema } from '@pranora/validation';
import { AuthButton, AuthField, AuthFooterLink, AuthScreen } from '../../features/auth/AuthForm';
import { OtpStep } from '../../features/auth/OtpStep';
import { safeNext } from '../../hooks/useOpenRoute';
import { useSession } from '../../hooks/useSession';
import { authApi } from '../../lib/auth-api';
import { emailSignInProblem } from '../../lib/emailSignIn';
import { Lock, CircleUserRound } from '../../lib/icons';

export default function MobileLoginScreen() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { locale, t } = useLocale();
  const { supabase, isAuthenticated, startSession } = useSession();

  /** A mobile number, or the email of an account that has no number, such as an admin's. */
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState<AuthApiResponse | null>(null);

  useEffect(() => {
    if (isAuthenticated) router.replace(signinPath(next ? safeNext(next) : null, '/') as never);
  }, [isAuthenticated, next, router]);

  const signInWithEmail = async () => {
    const email = identifier.trim().toLowerCase();
    const emailOk = emailSchema.safeParse(email).success;
    setFieldErrors({
      phone: emailOk ? undefined : t('auth:login.identifierInvalid'),
      password: password ? undefined : t('auth:login.passwordRequired'),
    });
    if (!emailOk || !password) return;
    setIsLoading(true);
    try {
      // The session provider notices the new session by itself
      const problem = supabase ? await emailSignInProblem(supabase, email, password) : 'failed';
      if (problem) setErrorMsg(t(`auth:errors.${problem}`));
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (identifier.includes('@')) {
      await signInWithEmail();
      return;
    }
    const parsed = loginSchema.safeParse({ phone: identifier, password, locale });
    if (!parsed.success) {
      const invalid = new Set(parsed.error.issues.map((issue) => issue.path[0]));
      setFieldErrors({
        phone: invalid.has('phone') ? t('auth:login.identifierInvalid') : undefined,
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

  if (otpSent)
    return <OtpStep sent={otpSent} password={password} onBack={() => setOtpSent(null)} />;

  return (
    <AuthScreen
      title={t('auth:login.title')}
      subtitle={t('auth:login.eitherSubtitle')}
      error={errorMsg}
      notice={next ? t('auth:login.needed') : undefined}
    >
      <AuthField
        label={`${t('auth:login.identifierLabel')} *`}
        icon={CircleUserRound}
        placeholder={t('auth:signup.phonePlaceholder')}
        value={identifier}
        onChangeText={(value) => {
          setIdentifier(value);
          setFieldErrors((prev) => ({ ...prev, phone: undefined }));
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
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
      <AuthFooterLink
        text=""
        link={t('auth:login.forgot')}
        onPress={() => router.push('/forgot-password' as never)}
      />
      <AuthFooterLink
        text={t('auth:signup.noAccount')}
        link={t('auth:signup.goToSignup')}
        onPress={() =>
          router.replace({ pathname: '/signup', params: next ? { next } : {} } as never)
        }
      />
    </AuthScreen>
  );
}
