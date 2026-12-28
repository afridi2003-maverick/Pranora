'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { createAuthApi } from '@pranora/api';
import { forgotPasswordSchema } from '@pranora/validation';
import { HomeLink } from '../../../../features/auth/HomeLink';

export default function ForgotPasswordPage() {
  const { t, locale } = useLocale();

  const [identifier, setIdentifier] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!forgotPasswordSchema.safeParse({ identifier }).success) {
      setErrorMsg(t('auth:login.identifierInvalid'));
      return;
    }

    setIsLoading(true);
    try {
      const res = await createAuthApi().forgotPassword(identifier, locale);
      if (res.success) setSent(true);
      else setErrorMsg(res.error ?? t('auth:networkError'));
    } catch {
      setErrorMsg(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12 bg-app-bg">
      <div className="w-full max-w-md space-y-5">
        <HomeLink />
        <Card className="p-6 sm:p-8 space-y-6 border border-stroke-subtle bg-app-card">
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold text-content-primary">
              {t('auth:forgot.title')}
            </h1>
            <p className="text-sm text-content-secondary">
              {t('auth:forgot.subtitle')}
            </p>
          </div>

          {sent ? (
            <div className="rounded-xl border border-accent/40 bg-app-tinted p-4 text-center space-y-3">
              <p className="text-sm font-medium text-content-primary">
                {t('auth:forgot.sent')}
              </p>
              <Link href={`/${locale}/login`} className="inline-block text-sm font-semibold text-accent hover:underline">
                {t('auth:forgot.back')}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                id="forgot-identifier"
                label={t('auth:login.identifierLabel')}
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={t('auth:login.identifierPlaceholder')}
                required
              />

              {errorMsg && (
                <div className="rounded-lg bg-danger-soft border border-danger-line p-3 text-sm text-danger" role="alert">
                  {errorMsg}
                </div>
              )}

              <Button type="submit" variant="primary" disabled={isLoading} className="w-full">
                {isLoading ? t('auth:forgot.submitting') : t('auth:forgot.submit')}
              </Button>

              <div className="text-center text-xs text-content-secondary pt-2">
                <Link href={`/${locale}/login`} className="text-accent font-semibold hover:underline">
                  {t('auth:forgot.back')}
                </Link>
              </div>
            </form>
          )}
        </Card>
      </div>
    </main>
  );
}
