'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { AlertCircle, Button, Card, CheckCircle2, Input, Lock, Mail, Phone, User } from '@pranora/ui';
import { registerUserAccount } from '@pranora/api';
import { signUpSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { authErrorMessage } from '../../../../lib/authErrors';
import { sendConfirmationEmail } from '../../../../lib/confirmEmail';
import { afterSignInPath, loginHref } from '../../../../lib/auth-redirect';

const EMPTY = { fullName: '', email: '', phone: '', password: '', confirmPassword: '' };
type Field = keyof typeof EMPTY;

const FIELDS = [
  { name: 'fullName', type: 'text', autoComplete: 'name', Icon: User },
  { name: 'email', type: 'email', autoComplete: 'email', Icon: Mail },
  { name: 'phone', type: 'tel', autoComplete: 'tel', Icon: Phone },
  { name: 'password', type: 'password', autoComplete: 'new-password', Icon: Lock },
  { name: 'confirmPassword', type: 'password', autoComplete: 'new-password', Icon: Lock },
] as const;

const FIELD_ERRORS: Record<Field, string> = {
  fullName: 'fullNameRequired',
  email: 'emailInvalid',
  phone: 'phoneInvalid',
  password: 'passwordWeak',
  confirmPassword: 'passwordMismatch',
};

export default function SignUpPage() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { supabase, isConfigured, isAuthenticated } = useSession();

  const [values, setValues] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [next, setNext] = useState<string>();
  /** Set once the account exists: does it still need its email confirmed? */
  const [created, setCreated] = useState<{ mustConfirm: boolean } | null>(null);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    setNext(new URLSearchParams(window.location.search).get('next') ?? undefined);
  }, []);

  useEffect(() => {
    if (isAuthenticated) router.replace(afterSignInPath(locale));
  }, [isAuthenticated, locale, router]);

  const showFieldErrors = (fields: string[]) =>
    setFieldErrors(
      Object.fromEntries(
        fields
          .filter((field): field is Field => field in FIELD_ERRORS)
          .map((field) => [field, t(`auth:signup.errors.${FIELD_ERRORS[field]}`)])
      )
    );

  const sendLink = async () => {
    setIsLoading(true);
    setError(null);
    setResent(false);
    try {
      const code = await sendConfirmationEmail(supabase, values.email.trim().toLowerCase(), locale);
      if (code) setError(authErrorMessage(t, code));
      else setResent(true);
    } catch {
      setError(authErrorMessage(t, 'send_failed'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    const input = { ...values, locale };
    const parsed = signUpSchema.safeParse(input);
    if (!parsed.success) {
      showFieldErrors(parsed.error.issues.map((issue) => String(issue.path[0])));
      return;
    }

    setIsLoading(true);
    try {
      const res = await registerUserAccount(input);
      if (!res.success) {
        if (res.fieldErrors) showFieldErrors(Object.keys(res.fieldErrors));
        setError(res.error ?? authErrorMessage(t));
        return;
      }
      const mustConfirm = res.requiresEmailVerification === true;
      setCreated({ mustConfirm });
      if (mustConfirm) await sendLink();
    } catch (err) {
      console.error('Sign-up failed', err);
      setError(t('auth:signup.errors.serverError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-bold text-accent">
            {t(created ? 'auth:signup.successTitle' : 'auth:signup.title')}
          </h1>
          {!created && (
            <p className="text-sm text-content-secondary mt-1">{t('auth:signup.subtitle')}</p>
          )}
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {!isConfigured && (
            <p className="p-3 mb-5 rounded-lg border border-warning-line bg-warning-soft text-warning text-sm">
              {t('auth:signup.localModeBanner')}
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 mb-5 text-sm text-danger bg-danger-soft rounded-lg border border-danger-line flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {created ? (
            <div className="space-y-4 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-accent" aria-hidden="true" />
              <p role="status" className="text-base text-content-primary">
                {t(created.mustConfirm ? 'auth:signup.successVerifyEmail' : 'auth:signup.successDesc')}
              </p>
              {created.mustConfirm && (
                <>
                  <p className="break-all text-base font-semibold text-content-primary">
                    {values.email.trim()}
                  </p>
                  {resent && (
                    <p className="text-sm text-content-secondary">{t('auth:signup.linkSent')}</p>
                  )}
                  <Button variant="secondary" isFullWidth disabled={isLoading} onClick={sendLink}>
                    {t('auth:signup.resendLink')}
                  </Button>
                </>
              )}
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {FIELDS.map(({ name, type, autoComplete, Icon }) => (
                <Input
                  key={name}
                  id={`signup-${name}`}
                  name={name}
                  type={type}
                  autoComplete={autoComplete}
                  required
                  label={t(`auth:signup.${name}Label`)}
                  placeholder={t(`auth:signup.${name}Placeholder`)}
                  helperText={name === 'password' ? t('auth:errors.weakPassword') : undefined}
                  value={values[name]}
                  error={fieldErrors[name]}
                  leftIcon={<Icon className="w-4 h-4" />}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    setValues((current) => ({ ...current, [name]: e.target.value }));
                    setFieldErrors((current) => ({ ...current, [name]: undefined }));
                  }}
                />
              ))}
              <Button type="submit" variant="primary" size="lg" disabled={isLoading} isFullWidth>
                {t(isLoading ? 'auth:signup.submitting' : 'auth:signup.submit')}
              </Button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
            <span>{t('auth:signup.haveAccount')} </span>
            <Link
              href={loginHref(locale, next)}
              className="inline-flex min-h-[48px] items-center font-semibold text-accent hover:underline"
            >
              {t('auth:signup.goToLogin')}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
