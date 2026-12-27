'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { passwordSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { useToast } from '../../../../components/ToastProvider';
import { dashboardPath } from '../../../../lib/auth-redirect';
import { authErrorMessage } from '../../../../lib/authErrors';
import { HomeLink } from '../../../../features/auth/HomeLink';

/** Opened from the reset email, which signs the person in through the link. */
export default function ResetPasswordPage() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { supabase, isLoading, isLive, isAuthenticated } = useSession();
  const { showToast } = useToast();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passwordSchema.safeParse(password).success) {
      setError(t('auth:errors.weakPassword'));
      return;
    }
    if (password !== repeat) {
      setError(t('auth:signup.errors.passwordMismatch'));
      return;
    }

    setIsSaving(true);
    try {
      const { error: saveError } = await supabase.auth.updateUser({ password });
      if (saveError) {
        setError(authErrorMessage(t, saveError.code));
        return;
      }
      showToast({ type: 'success', message: t('auth:reset.saved') });
      router.replace(dashboardPath(locale));
    } catch (err) {
      console.error('Saving the new password failed', err);
      setError(authErrorMessage(t));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <HomeLink />
        <Card className="p-6 sm:p-8 space-y-6 border border-stroke-subtle bg-app-card">
          <div className="text-center space-y-2">
            <h1 className="text-2xl font-bold text-content-primary">{t('auth:reset.title')}</h1>
            <p className="text-sm text-content-secondary">{t('auth:reset.subtitle')}</p>
          </div>

          {isLoading ? (
            <p className="text-center text-sm text-content-secondary">{t('common:load.loading')}</p>
          ) : !isLive || !isAuthenticated ? (
            <div className="space-y-4 text-center">
              <p role="alert" className="text-sm text-content-primary">
                {t('auth:reset.badLink')}
              </p>
              <Link href={`/${locale}/forgot-password`} className="block">
                <Button variant="primary" size="lg" isFullWidth>
                  {t('auth:reset.newLink')}
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                label={t('auth:signup.passwordLabel')}
                helperText={t('auth:errors.weakPassword')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Input
                id="repeat-password"
                type="password"
                autoComplete="new-password"
                label={t('auth:signup.confirmPasswordLabel')}
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              <Button type="submit" variant="primary" size="lg" disabled={isSaving} isFullWidth>
                {isSaving ? t('auth:reset.saving') : t('auth:reset.save')}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </main>
  );
}
