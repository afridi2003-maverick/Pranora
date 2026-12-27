'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createAuthApi, type AuthApiResponse } from '@pranora/api';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Input } from '@pranora/ui';
import { AUTH_CODE_MAX_LENGTH, authCodeSchema } from '@pranora/validation';
import { useToast } from '../../components/ToastProvider';
import { useSession } from '../../hooks/useSession';
import { afterSignInPath } from '../../lib/auth-redirect';
import { AuthCard } from './AuthCard';

interface OtpStepProps {
  /** Response that asked for the code. */
  sent: AuthApiResponse;
  password: string;
  fullName?: string;
  email?: string;
  /** Opened after signing in, in place of the page the visitor came from. */
  continueTo?: string;
  onBack: () => void;
}

/** Asks for the emailed code. A correct code opens the account and signs the user in. */
export function OtpStep({ sent, password, fullName, email, continueTo, onBack }: OtpStepProps) {
  const router = useRouter();
  const { locale, t } = useLocale();
  const { startSession } = useSession();
  const { showToast } = useToast();
  const [code, setCode] = useState('');
  const [devOtp, setDevOtp] = useState(sent.devOtp);
  const [seconds, setSeconds] = useState(sent.retryAfter ?? 60);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = sent.phone ?? '';
  const address = sent.email ?? email;

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setIsLoading(true);
    try {
      await action();
    } catch {
      setError(t('auth:networkError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authCodeSchema.safeParse(code).success) {
      setError(t('auth:otp.invalid'));
      return;
    }
    void run(async () => {
      const res = await createAuthApi().verifyOtp({ phone, code, password, fullName, email: address }, locale);
      if (!res.success) {
        setError(res.error ?? t('auth:networkError'));
        return;
      }
      await startSession(res);
      showToast({ type: 'success', message: t('auth:otp.success') });
      router.replace(continueTo ?? afterSignInPath(locale));
    });
  };

  const handleResend = () =>
    run(async () => {
      const res = await createAuthApi().resendOtp({ phone, email: address, password }, locale);
      if (res.retryAfter) setSeconds(res.retryAfter);
      if (!res.success) {
        setError(res.error ?? t('auth:networkError'));
        return;
      }
      setCode('');
      setDevOtp(res.devOtp);
      showToast({ type: 'success', message: t('auth:otp.sent') });
    });

  return (
    <AuthCard title={t('auth:otp.title')} subtitle={t('auth:otp.subtitle', { address: address ?? phone })} error={error}>
      {devOtp && (
        <p className="p-3 mb-4 rounded-lg border border-warning-line bg-warning-soft text-warning text-xs">
          {t('auth:otp.devHint', { code: devOtp })}
        </p>
      )}
      <form onSubmit={handleVerify} noValidate className="space-y-4">
        <Input
          id="otp-code"
          name="otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={AUTH_CODE_MAX_LENGTH}
          label={t('auth:otp.label')}
          placeholder="••••••"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, ''));
            setError(null);
          }}
          className="text-center tracking-widest text-xl font-bold font-mono"
        />
        <Button type="submit" variant="primary" size="lg" disabled={isLoading} isFullWidth>
          {isLoading ? t('auth:otp.verifying') : t('auth:otp.verify')}
        </Button>
      </form>

      <div className="mt-5 flex flex-col items-center gap-3 text-xs">
        {seconds > 0 ? (
          <span className="text-content-secondary">{t('auth:otp.resendIn', { seconds: formatNumber(seconds, locale) })}</span>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            disabled={isLoading}
            className="font-semibold text-accent hover:underline cursor-pointer"
          >
            {t('auth:otp.resend')}
          </button>
        )}
        <button
          type="button"
          onClick={onBack}
          className="text-content-secondary hover:text-content-primary hover:underline cursor-pointer"
        >
          {t('auth:otp.back')}
        </button>
      </div>
    </AuthCard>
  );
}
