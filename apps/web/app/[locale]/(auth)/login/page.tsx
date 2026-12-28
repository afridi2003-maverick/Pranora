'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createAuthApi,
  readSigninRole,
  SIGNIN_ROLES,
  type AuthApiResponse,
  type SigninRole,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Button, Input, Select, User } from '@pranora/ui';
import { emailSchema, loginSchema } from '@pranora/validation';
import { useToast } from '../../../../components/ToastProvider';
import { AuthCard } from '../../../../features/auth/AuthCard';
import { OtpStep } from '../../../../features/auth/OtpStep';
import { PasswordField } from '../../../../features/auth/PasswordField';
import { DEMO_ROLE_LIST, useSession, type DemoRole } from '../../../../hooks/useSession';
import { afterSignInPath, signupHref } from '../../../../lib/auth-redirect';
import { authErrorMessage } from '../../../../lib/authErrors';
import { signInWithEmail } from '../../../../lib/emailSignIn';
import { useFocusFirstError } from '../../../../hooks/useFocusFirstError';

export default function LoginPage() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const { isAuthenticated, isDemoLoginEnabled, signInDemo, startSession, supabase, refreshSession } =
    useSession();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  /** Null opens the dashboard used last. */
  const [role, setRole] = useState<SigninRole | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  /** Goes up on each refused submit. The errors themselves also change while typing. */
  const [failedTries, setFailedTries] = useState(0);
  const formRef = useFocusFirstError<HTMLFormElement>(failedTries);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState<AuthApiResponse | null>(null);
  const [next, setNext] = useState<string>();
  /** A role picked before the page has started would be lost, so the list opens after that. */
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    setIsReady(true);
    setNext(new URLSearchParams(window.location.search).get('next') ?? undefined);
  }, []);

  useEffect(() => {
    if (isAuthenticated) router.replace(afterSignInPath(locale, role));
  }, [isAuthenticated, locale, role, router]);

  const openDemo = (demoRole: DemoRole) => {
    setRole(null);
    signInDemo(demoRole);
    showToast({ type: 'success', message: t('dash-core:demo.started') });
  };

  /** Accounts made with an email have no phone number, so they sign in with Supabase directly. */
  const signInByEmail = async () => {
    const emailOk = emailSchema.safeParse(identifier.trim()).success;
    if (!emailOk || !password) {
      setFieldErrors({
        identifier: emailOk ? undefined : t('auth:login.identifierInvalid'),
        password: password ? undefined : t('auth:login.passwordRequired'),
      });
      setFailedTries((n) => n + 1);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const failed = await signInWithEmail(supabase, t, identifier, password);
      if (failed) {
        setErrorMsg(
          failed.code === 'email_not_confirmed'
            ? t('auth:login.notVerified')
            : failed.message ?? authErrorMessage(t, failed.code)
        );
        return;
      }
      await refreshSession();
      showToast({ type: 'success', message: t('auth:login.success') });
      router.replace(afterSignInPath(locale, role));
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (identifier.includes('@')) {
      await signInByEmail();
      return;
    }

    const parsed = loginSchema.safeParse({ phone: identifier, password, locale });
    if (!parsed.success) {
      const invalid = new Set(parsed.error.issues.map((issue) => issue.path[0]));
      setFieldErrors({
        identifier: invalid.has('phone') ? t('auth:login.identifierInvalid') : undefined,
        password: invalid.has('password') ? t('auth:login.passwordRequired') : undefined,
      });
      setFailedTries((n) => n + 1);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const res = await createAuthApi().login(parsed.data, locale);
      if (res.otpRequired) {
        setOtpSent(res);
        return;
      }
      if (!res.success) {
        setErrorMsg(res.error ?? t('auth:networkError'));
        return;
      }
      await startSession(res);
      showToast({ type: 'success', message: t('auth:login.success') });
      router.replace(afterSignInPath(locale, role));
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  if (otpSent) {
    return (
      <OtpStep
        sent={otpSent}
        password={password}
        continueTo={afterSignInPath(locale, role)}
        onBack={() => setOtpSent(null)}
      />
    );
  }

  return (
    <AuthCard title={t('auth:login.title')} subtitle={t('auth:login.eitherSubtitle')} error={errorMsg} notice={next ? t('auth:login.needed') : undefined}>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
        <Select
          id="login-role"
          disabled={!isReady}
          label={t('auth:login.roleLabel')}
          helperText={t('auth:login.roleHint')}
          value={role ?? ''}
          onChange={(e) => setRole(readSigninRole(e.target.value))}
          options={[
            { value: '', label: t('auth:login.roleLast') },
            ...SIGNIN_ROLES.map((key) => ({ value: key, label: t(`dash-core:roles.${key}`) })),
          ]}
        />
        <Input
          id="login-identifier"
          name="username"
          type="text"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          label={`${t('auth:login.identifierLabel')} *`}
          placeholder={t('auth:login.identifierPlaceholder')}
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
          }}
          leftIcon={<User className="w-4 h-4" />}
          error={fieldErrors.identifier}
          className="text-base"
        />
        <PasswordField
          id="login-password"
          label={t('auth:signup.passwordLabel')}
          placeholder={t('auth:login.passwordPlaceholder')}
          autoComplete="current-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            setFieldErrors((prev) => ({ ...prev, password: undefined }));
          }}
          error={fieldErrors.password}
        />
        <Button type="submit" variant="primary" size="lg" disabled={isLoading} isFullWidth className="mt-2">
          {isLoading ? t('auth:login.submitting') : t('auth:login.submit')}
        </Button>
        <Link
          href={`/${locale}/forgot-password`}
          className="flex min-h-[48px] items-center justify-center text-sm font-semibold text-accent hover:underline"
        >
          {t('auth:login.forgot')}
        </Link>
      </form>

      {isDemoLoginEnabled && (
        <section
          aria-labelledby="demo-title"
          className="mt-4 space-y-3 border-t border-stroke-subtle pt-5"
        >
          <div>
            <h2 id="demo-title" className="text-lg font-bold text-content-primary">
              {t('dash-core:demo.title')}
            </h2>
            <p className="text-sm text-content-secondary">{t('dash-core:demo.note')}</p>
          </div>
          {DEMO_ROLE_LIST.map((role) => (
            <Button key={role} variant="secondary" isFullWidth onClick={() => openDemo(role)}>
              {t(`dash-core:roles.${role}`)}
            </Button>
          ))}
        </section>
      )}

      <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
        <span>{t('auth:signup.noAccount')} </span>
        <Link href={signupHref(locale, next)} className="font-semibold text-accent hover:underline">
          {t('auth:signup.goToSignup')}
        </Link>
      </div>
      {next && /\/(super)?admin(\/|$)/.test(next) && (
        <Link
          href={`/${locale}/staff-login?next=${encodeURIComponent(next)}`}
          className="flex min-h-[48px] items-center justify-center text-sm font-semibold text-accent hover:underline"
        >
          {t('auth:login.staffLink')}
        </Link>
      )}
    </AuthCard>
  );
}
