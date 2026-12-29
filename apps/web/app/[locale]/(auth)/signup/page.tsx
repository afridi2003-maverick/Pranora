'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Input, Mail, Phone, User } from '@pranora/ui';
import { createAuthApi, signupRolePath, type AuthApiResponse, type AccountType } from '@pranora/api';
import { signUpSchema } from '@pranora/validation';
import { AuthCard } from '../../../../features/auth/AuthCard';
import { OtpStep } from '../../../../features/auth/OtpStep';
import { PasswordField } from '../../../../features/auth/PasswordField';
import { RoleChoices } from '../../../../features/auth/RoleChoices';
import { useSession } from '../../../../hooks/useSession';
import { afterSignInPath, loginHref } from '../../../../lib/auth-redirect';
import { useFocusFirstError } from '../../../../hooks/useFocusFirstError';

type FieldErrors = Partial<Record<'fullName' | 'phone' | 'email' | 'password' | 'confirmPassword', string>>;

export default function SignUpPage() {
  const router = useRouter();
  const { locale, isBangla, t } = useLocale();
  const { isAuthenticated } = useSession();

  const [role, setRole] = useState<AccountType>('consumer');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  /** Goes up on each refused submit. The errors themselves also change while typing. */
  const [failedTries, setFailedTries] = useState(0);
  const formRef = useFocusFirstError<HTMLFormElement>(failedTries);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState<AuthApiResponse | null>(null);
  const [next, setNext] = useState<string>();

  useEffect(() => {
    setNext(new URLSearchParams(window.location.search).get('next') ?? undefined);
  }, []);

  /** A chosen work role still needs its details, so that comes before the page the visitor wanted. */
  const rolePath = signupRolePath(role);
  const continueTo = rolePath ? `/${locale}${rolePath}` : undefined;

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(continueTo ?? afterSignInPath(locale));
    }
  }, [isAuthenticated, continueTo, locale, router]);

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
      setFailedTries((n) => n + 1);
      setErrorMsg(Object.values(nextErrors)[0] || t('auth:signup.errors.serverError'));
      return;
    }

    setFieldErrors({});
    setIsLoading(true);

    try {
      const res = await createAuthApi().signUp(parsed.data, locale);
      if (!res.success) {
        setFieldErrors((res.fieldErrors ?? {}) as FieldErrors);
        setFailedTries((n) => n + 1);
        setErrorMsg(res.error ?? t('auth:signup.errors.serverError'));
        return;
      }
      setOtpSent(res);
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
        fullName={fullName.trim()}
        email={email.trim()}
        onBack={() => setOtpSent(null)}
      />
    );
  }

  return (
    <AuthCard title={t('auth:signup.title')} subtitle={t('auth:signup.subtitle')} error={errorMsg} notice={next ? t('auth:login.needed') : undefined}>
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <RoleChoices
            label={t('auth:signup.startLabel')}
            hint={t('auth:signup.startHint')}
            value={role}
            onChange={(chosen) => setRole(chosen ?? 'consumer')}
          />
          {rolePath && (
            <p role="status" className="mt-3 text-sm text-content-secondary">
              {t('auth:signup.startNote')}
            </p>
          )}
        </div>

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

        <PasswordField
          id="signup-password"
          label={t('auth:signup.passwordLabel')}
          placeholder={t('auth:signup.passwordPlaceholder')}
          autoComplete="new-password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            clearFieldError('password');
          }}
          error={fieldErrors.password}
        />

        <PasswordField
          id="signup-confirm-password"
          label={t('auth:signup.confirmPasswordLabel')}
          placeholder={t('auth:signup.confirmPasswordPlaceholder')}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(value) => {
            setConfirmPassword(value);
            clearFieldError('confirmPassword');
          }}
          error={fieldErrors.confirmPassword}
        />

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
          href={loginHref(locale, next)}
          className="font-semibold text-accent hover:underline"
        >
          {t('auth:signup.goToLogin')}
        </Link>
      </div>
    </AuthCard>
  );
}
