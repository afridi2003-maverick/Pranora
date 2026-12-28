'use client';

import React, { useState } from 'react';
import type { AuthApiResponse } from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { addLoginPhoneSchema } from '@pranora/validation';
import { useToast } from '../../components/ToastProvider';
import { useSession } from '../../hooks/useSession';

/** Shown while an account has no mobile number, because phone login cannot find it without one. */
export function AddPhoneCard() {
  const { locale, t } = useLocale();
  const { isLive, profile, authFetch, refreshSession } = useSession();
  const { showToast } = useToast();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(false);

  if (!isLive || !profile || profile.phone) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = addLoginPhoneSchema.safeParse({ phone, locale });
    if (!parsed.success) {
      setError(t('auth:addPhone.invalid'));
      return;
    }
    setError(undefined);
    setIsLoading(true);
    try {
      const response = await authFetch('/api/auth/phone', { method: 'POST', body: JSON.stringify(parsed.data) });
      const result = (await response.json()) as AuthApiResponse;
      if (!result.success) {
        setError(result.error ?? t('auth:networkError'));
        return;
      }
      showToast({ type: 'success', message: t('auth:addPhone.success') });
      await refreshSession();
    } catch {
      setError(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-lg font-bold text-content-primary">{t('auth:addPhone.title')}</h2>
      <p className="mt-1 text-sm text-content-secondary">{t('auth:addPhone.text')}</p>
      <form onSubmit={handleSubmit} noValidate className="mt-4 max-w-md space-y-3">
        <Input
          id="add-phone"
          type="tel"
          autoComplete="tel"
          label={t('auth:addPhone.label')}
          placeholder="01712345678"
          value={phone}
          error={error}
          onChange={(e) => {
            setPhone(e.target.value);
            setError(undefined);
          }}
        />
        <Button type="submit" variant="primary" disabled={isLoading}>
          {isLoading ? t('auth:addPhone.saving') : t('auth:addPhone.submit')}
        </Button>
      </form>
    </Card>
  );
}
