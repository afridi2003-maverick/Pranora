'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createAuthApi, type AuthApiResponse } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Button, Input, Phone } from '@pranora/ui';
import { loginSchema } from '@pranora/validation';
import { useToast } from '../../../../components/ToastProvider';
import { AuthCard } from '../../../../features/auth/AuthCard';
import { OtpStep } from '../../../../features/auth/OtpStep';
import { PasswordField } from '../../../../features/auth/PasswordField';
import { useSession } from '../../../../hooks/useSession';

export default function LoginPage() {
  const router = useRouter();
  const { locale, t } = useLocale();
  const { isAuthenticated, startSession } = useSession();
  const { showToast } = useToast();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState<AuthApiResponse | null>(null);

  useEffect(() => {
    if (isAuthenticated) router.replace(`/${locale}`);
  }, [isAuthenticated, locale, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      router.replace(`/${locale}`);
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  if (otpSent) return <OtpStep sent={otpSent} password={password} onBack={() => setOtpSent(null)} />;

  return (
    <AuthCard title={t('auth:login.title')} subtitle={t('auth:login.subtitle')} error={errorMsg}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          id="login-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="username"
          required
          label={`${t('auth:signup.phoneLabel')} *`}
          placeholder={t('auth:signup.phonePlaceholder')}
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            setFieldErrors((prev) => ({ ...prev, phone: undefined }));
          }}
          leftIcon={<Phone className="w-4 h-4" />}
          error={fieldErrors.phone}
          className="font-mono text-base"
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
      </form>

      <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
        <span>{t('auth:signup.noAccount')} </span>
        <Link href={`/${locale}/signup`} className="font-semibold text-green-700 dark:text-lime-400 hover:underline">
          {t('auth:signup.goToSignup')}
        </Link>
      </div>
    </AuthCard>
  );
}
