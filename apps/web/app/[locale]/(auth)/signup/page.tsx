'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  Input,
  Eye,
  EyeOff,
  User,
  Phone,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
} from '@pranora/ui';
import { registerUserAccount, type SignUpUserSummary } from '@pranora/api';
import { signUpSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { useToast } from '../../../../components/ToastProvider';

type FieldErrors = Partial<Record<'fullName' | 'phone' | 'email' | 'password' | 'confirmPassword', string>>;

export default function SignUpPage() {
  const router = useRouter();
  const { locale, isBangla, t } = useLocale();
  const { isAuthenticated } = useSession();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdUser, setCreatedUser] = useState<SignUpUserSummary | null>(null);
  const [requiresEmailVerification, setRequiresEmailVerification] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(`/${locale}`);
    }
  }, [isAuthenticated, locale, router]);

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (errorMsg) setErrorMsg(null);
  };

  const mapZodErrors = (issues: Array<{ path: (string | number)[]; message: string }>): FieldErrors => {
    const errors: FieldErrors = {};
    for (const issue of issues) {
      const key = issue.path[0] as keyof FieldErrors | undefined;
      if (!key || errors[key]) continue;

      switch (key) {
        case 'fullName':
          errors.fullName = t('auth:signup.errors.fullNameRequired');
          break;
        case 'phone':
          errors.phone = issue.message.toLowerCase().includes('required')
            ? t('auth:signup.errors.phoneRequired')
            : t('auth:signup.errors.phoneInvalid');
          break;
        case 'email':
          errors.email = !email.trim()
            ? t('auth:signup.errors.emailRequired')
            : t('auth:signup.errors.emailInvalid');
          break;
        case 'password':
          errors.password = t('auth:signup.errors.passwordWeak');
          break;
        case 'confirmPassword':
          errors.confirmPassword = t('auth:signup.errors.passwordMismatch');
          break;
      }
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = signUpSchema.safeParse({
      fullName,
      phone,
      email,
      password,
      confirmPassword,
      locale: isBangla ? 'bn' : 'en',
    });

    if (!parsed.success) {
      const nextErrors = mapZodErrors(parsed.error.issues);
      setFieldErrors(nextErrors);
      setErrorMsg(Object.values(nextErrors)[0] || t('auth:signup.errors.serverError'));
      return;
    }

    setFieldErrors({});
    setIsLoading(true);

    try {
      const res = await registerUserAccount({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        email: parsed.data.email,
        password: parsed.data.password,
        confirmPassword: parsed.data.confirmPassword,
        locale: parsed.data.locale,
      });

      if (!res.success || !res.user) {
        if (res.fieldErrors) {
          setFieldErrors(res.fieldErrors as FieldErrors);
        }
        const fallbackErr =
          res.code === 'DUPLICATE_BOTH'
            ? t('auth:signup.errors.duplicateBoth')
            : res.code === 'DUPLICATE_PHONE'
            ? t('auth:signup.errors.duplicatePhone')
            : res.code === 'DUPLICATE_EMAIL'
            ? t('auth:signup.errors.duplicateEmail')
            : t('auth:signup.errors.serverError');
        setErrorMsg(res.error || fallbackErr);
        return;
      }

      setCreatedUser(res.user);
      setRequiresEmailVerification(Boolean(res.requiresEmailVerification));
      showToast({
        type: 'success',
        message: res.message || t('auth:signup.successTitle'),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t('auth:signup.errors.serverError')
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (createdUser) {
    return (
      <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md">
          <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-green-600/40 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-full bg-green-600/15 text-green-600 dark:text-lime-400 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold text-green-800 dark:text-lime-400">
                {t('auth:signup.successTitle')}
              </h1>
              <p className="text-sm text-content-secondary">
                {requiresEmailVerification
                  ? t('auth:signup.successVerifyEmail')
                  : t('auth:signup.successDesc')}
              </p>
            </div>

            <div className="rounded-lg border border-stroke-subtle bg-app-elevated/60 p-4 text-left space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-content-secondary">{t('auth:signup.fullNameLabel')}</span>
                <span className="font-semibold text-content-primary text-right">{createdUser.fullName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-content-secondary">{t('auth:signup.phoneLabel')}</span>
                <span className="font-mono font-semibold text-green-700 dark:text-lime-400">
                  {createdUser.phone}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-content-secondary">{t('auth:signup.emailLabel')}</span>
                <span className="font-medium text-content-primary truncate max-w-[200px]">
                  {createdUser.email}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="button"
                variant="primary"
                size="lg"
                isFullWidth
                onClick={() => router.push(`/${locale}/login`)}
              >
                {t('auth:signup.goToLogin')}
              </Button>
              <Link
                href={`/${locale}`}
                className="text-xs font-medium text-content-secondary hover:text-content-primary hover:underline py-1"
              >
                {isBangla ? 'হোম পেজে যান' : 'Go to Home'}
              </Link>
            </div>
          </Card>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        {/* Brand header */}
        <div className="text-center">
          <span className="text-4xl mb-2 inline-block" aria-hidden="true">
            🐾
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-800 dark:text-lime-400">
            {t('auth:signup.title')}
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            {t('auth:signup.subtitle')}
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 mb-5 text-sm text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-200 rounded-lg border border-red-200 dark:border-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* Full Name */}
            <Input
              id="signup-fullname"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              label={`${t('auth:signup.fullNameLabel')} *`}
              placeholder={t('auth:signup.fullNamePlaceholder')}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError('fullName');
              }}
              leftIcon={<User className="w-4 h-4" />}
              error={fieldErrors.fullName}
            />

            {/* Phone Number (mandatory) */}
            <Input
              id="signup-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              aria-required="true"
              label={`${t('auth:signup.phoneLabel')} *`}
              placeholder={t('auth:signup.phonePlaceholder')}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError('phone');
              }}
              leftIcon={<Phone className="w-4 h-4" />}
              error={fieldErrors.phone}
              className="font-mono text-base"
            />

            {/* Email Address */}
            <Input
              id="signup-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              label={`${t('auth:signup.emailLabel')} *`}
              placeholder={t('auth:signup.emailPlaceholder')}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
              }}
              leftIcon={<Mail className="w-4 h-4" />}
              error={fieldErrors.email}
            />

            {/* Password with persistent Show/Hide toggle */}
            <div className="w-full flex flex-col gap-1.5 text-left">
              <label htmlFor="signup-password" className="text-sm font-medium text-content-primary">
                {t('auth:signup.passwordLabel')} <span className="text-emergency-600 dark:text-red-400">*</span>
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-content-secondary pointer-events-none">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  placeholder={t('auth:signup.passwordPlaceholder')}
                  className={`w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-md text-base bg-app-card text-content-primary border transition-colors duration-150
                    placeholder:text-content-disabled focus:outline-none focus:ring-2 focus:ring-green-600 focus:border-transparent
                    ${fieldErrors.password ? 'border-emergency-500 ring-1 ring-emergency-500' : 'border-stroke-subtle hover:border-stroke-medium'}
                  `}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('auth:signup.hidePassword') : t('auth:signup.showPassword')}
                  className="absolute right-3 p-1 text-content-secondary hover:text-content-primary transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-xs text-emergency-600 dark:text-emergency-500 font-medium">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Confirm Password with persistent Show/Hide toggle */}
            <div className="w-full flex flex-col gap-1.5 text-left">
              <label htmlFor="signup-confirm-password" className="text-sm font-medium text-content-primary">
                {t('auth:signup.confirmPasswordLabel')}{' '}
                <span className="text-emergency-600 dark:text-red-400">*</span>
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-content-secondary pointer-events-none">
                  <Lock className="w-4 h-4" />
                </span>
                <input
                  id="signup-confirm-password"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearFieldError('confirmPassword');
                  }}
                  placeholder={t('auth:signup.confirmPasswordPlaceholder')}
                  className={`w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-md text-base bg-app-card text-content-primary border transition-colors duration-150
                    placeholder:text-content-disabled focus:outline-none focus:ring-2 focus:ring-green-600 focus:border-transparent
                    ${fieldErrors.confirmPassword ? 'border-emergency-500 ring-1 ring-emergency-500' : 'border-stroke-subtle hover:border-stroke-medium'}
                  `}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword ? t('auth:signup.hidePassword') : t('auth:signup.showPassword')
                  }
                  className="absolute right-3 p-1 text-content-secondary hover:text-content-primary transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-xs text-emergency-600 dark:text-emergency-500 font-medium">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isLoading}
              isFullWidth
              className="mt-2"
            >
              {isLoading ? t('auth:signup.submitting') : t('auth:signup.submit')}
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
            <span>{t('auth:signup.haveAccount')} </span>
            <Link
              href={`/${locale}/login`}
              className="font-semibold text-green-700 dark:text-lime-400 hover:underline"
            >
              {t('auth:signup.goToLogin')}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
