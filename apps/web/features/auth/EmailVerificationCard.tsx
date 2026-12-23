'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import {
  confirmEmailVerification,
  getEmailVerificationStatus,
  requestEmailVerification,
  type EmailVerificationPurpose,
  type EmailVerificationStatus,
} from '@pranora/api';
import { emailSchema } from '@pranora/validation';
import { useSession } from '../../hooks/useSession';
import { useToast } from '../../components/ToastProvider';
import { authErrorMessage } from '../../lib/authErrors';

export interface EmailVerificationCardProps {
  purpose?: EmailVerificationPurpose;
  providerId?: string | null;
  initialEmail?: string | null;
  onVerified?: (email: string) => void;
}

export function EmailVerificationCard({
  purpose = 'account_email',
  providerId = null,
  initialEmail = null,
  onVerified,
}: EmailVerificationCardProps) {
  const { t, locale, isBangla } = useLocale();
  const { supabase, isConfigured, isLive, isAuthenticated, user, profile, refreshSession, authFetch } =
    useSession();
  const { showToast } = useToast();

  const clientOrNull = isLive ? supabase : null;

  const [email, setEmail] = useState(
    initialEmail || profile?.email || user?.email || ''
  );
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [statusData, setStatusData] = useState<EmailVerificationStatus | null>(null);
  const [demoHint, setDemoHint] = useState<{ code?: string; token?: string } | null>(null);

  const loadStatus = useCallback(async () => {
    if (purpose !== 'account_email') return;
    if (isConfigured && !isAuthenticated) return;

    try {
      const res = await getEmailVerificationStatus(clientOrNull);
      setStatusData(res);
      if (res.email && !email) {
        setEmail(res.email);
      }
      if (res.pending && step === 'input') {
        setEmail(res.pending.email);
        setStep('verify');
      }
    } catch {
      // Ignore if status RPC is unavailable in offline preview
    }
  }, [purpose, isConfigured, isAuthenticated, clientOrNull, email, step]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const sendCode = async (address: string) => {
    const locale = isBangla ? 'bn' : 'en';
    if (isLive) {
      const resp = await authFetch('/api/email/verification', {
        method: 'POST',
        body: JSON.stringify({ email: address, purpose, providerId, locale }),
      });
      const data = (await resp.json().catch(() => ({}))) as { success?: boolean; code?: string };
      if (data.code !== 'not_configured') {
        return { success: resp.ok && data.success === true, email: address, code: data.code };
      }
    }
    // Demo mode, or a server that sends email through the Supabase function instead
    return requestEmailVerification(clientOrNull, {
      email: address,
      purpose,
      providerId,
      locale,
      appBaseUrl: window.location.origin,
    });
  };

  const handleRequestVerification = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) {
      setErrorMsg(
        isBangla ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.'
      );
      return;
    }

    if (isConfigured && !isAuthenticated) {
      setErrorMsg(
        isBangla
          ? 'ইমেইল যাচাই করতে আগে লগইন করুন।'
          : 'Please sign in first to verify your email address.'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await sendCode(parsed.data);

      if (!res.success) {
        setErrorMsg(authErrorMessage(t, res.code ?? 'send_failed'));
        return;
      }

      setEmail(res.email || parsed.data);
      setStep('verify');
      setCountdown(60);
      setDemoHint(
        'demoCode' in res && res.demoCode ? { code: res.demoCode, token: res.demoToken } : null
      );
      setInfoMsg(
        isBangla
          ? `${res.email || parsed.data} ঠিকানায় ৬ সংখ্যার কোড ও ভেরিফিকেশন লিংক পাঠানো হয়েছে।`
          : `A 6-digit verification code and confirmation link have been sent to ${res.email || parsed.data}.`
      );
    } catch (err) {
      console.error('Email verification failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!/^\d{6}$/.test(code.trim())) {
      setErrorMsg(
        isBangla ? '৬ সংখ্যার সঠিক কোড লিখুন।' : 'Enter a valid 6-digit verification code.'
      );
      return;
    }

    setIsLoading(true);
    try {
      const res = await confirmEmailVerification(clientOrNull, {
        email: email.trim().toLowerCase(),
        code: code.trim(),
        purpose,
      });

      if (!res.success) {
        setErrorMsg(authErrorMessage(t, res.code ?? 'code_wrong'));
        setCode('');
        return;
      }

      setDemoHint(null);
      setCode('');
      setStep('input');
      if (isConfigured) {
        await refreshSession();
      }
      await loadStatus();

      const verifiedAddress = res.email || email.trim().toLowerCase();
      setInfoMsg(
        isBangla
          ? `${verifiedAddress} সফলভাবে যাচাই হয়েছে!`
          : `${verifiedAddress} has been verified!`
      );
      showToast({
        type: 'success',
        message: isBangla ? 'ইমেইল যাচাই সফল হয়েছে!' : 'Email verified successfully!',
      });
      onVerified?.(verifiedAddress);
    } catch (err) {
      console.error('Email verification failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  const isVerifiedCurrent =
    Boolean(statusData?.emailVerified || profile?.email_verified) &&
    (statusData?.email || profile?.email || '').toLowerCase() ===
      email.trim().toLowerCase();

  return (
    <Card className="p-6 sm:p-8 bg-app-card border border-stroke-subtle rounded-xl space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-content-primary">
            {isBangla ? 'ইমেইল ভেরিফিকেশন' : 'Email Verification'}
          </h2>
          <p className="text-xs sm:text-sm text-content-secondary mt-1">
            {isBangla
              ? 'রসিদ, জরুরি আপডেট ও অ্যাকাউন্ট নিরাপত্তার জন্য আপনার ইমেইল যাচাই করুন।'
              : 'Verify your email address for receipts, account security, and notifications.'}
          </p>
        </div>

        <span
          className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
            statusData?.emailVerified || profile?.email_verified
              ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-lime-300'
              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
          }`}
        >
          {statusData?.emailVerified || profile?.email_verified
            ? isBangla
              ? '✓ যাচাইকৃত'
              : '✓ Verified'
            : isBangla
            ? 'অযাচাইকৃত'
            : 'Unverified'}
        </span>
      </div>

      {!isLive && (
        <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-200 text-xs">
          {t('auth:emailCode.demo')}
        </div>
      )}

      {isConfigured && !isAuthenticated && (
        <div className="p-3 rounded-lg border border-stroke-medium bg-app-elevated text-xs text-content-secondary flex items-center justify-between gap-2">
          <span>
            {isBangla
              ? 'কোড পাঠাতে আগে আপনার অ্যাকাউন্টে লগইন করুন।'
              : 'Sign in to your account to send a 6-digit verification code.'}
          </span>
          <Link href={`/${locale}/login`}>
            <Button variant="primary" size="sm">
              {isBangla ? 'লগইন' : 'Sign In'}
            </Button>
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 text-sm text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-200 rounded-lg border border-red-200 dark:border-red-800">
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div className="p-3 text-sm text-green-700 bg-green-50 dark:bg-green-900/30 dark:text-green-200 rounded-lg border border-green-200 dark:border-green-800">
          {infoMsg}
        </div>
      )}

      {demoHint && (
        <div className="p-3 rounded-lg border border-dashed border-green-600/50 bg-app-elevated text-xs space-y-1.5">
          <div className="font-semibold text-content-primary">
            {isBangla ? 'ডেমো টেস্টিং তথ্য:' : 'Local Demo Verification Preview:'}
          </div>
          {demoHint.code && (
            <div className="text-content-secondary">
              OTP Code: <span className="font-mono font-bold text-content-primary">{demoHint.code}</span>
            </div>
          )}
          {demoHint.token && (
            <div>
              <Link
                href={`/${locale}/verify-email?token=${encodeURIComponent(demoHint.token)}`}
                className="text-green-700 dark:text-lime-400 underline font-medium"
              >
                {isBangla ? 'অথবা সরাসরি ভেরিফাই লিংকে ক্লিক করুন →' : 'Or click verification link directly →'}
              </Link>
            </div>
          )}
        </div>
      )}

      {step === 'input' ? (
        <form onSubmit={handleRequestVerification} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">
              {isBangla ? 'ইমেইল ঠিকানা' : 'Email Address'}
            </label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isLoading || isVerifiedCurrent || (isConfigured && !isAuthenticated)}
            className="w-full"
          >
            {isLoading
              ? isBangla
                ? 'পাঠানো হচ্ছে...'
                : 'Sending...'
              : isVerifiedCurrent
              ? isBangla
                ? 'এই ইমেইলটি ইতোমধ্যে যাচাইকৃত'
                : 'Already Verified'
              : isBangla
              ? 'ভেরিফিকেশন কোড ও লিংক পাঠান'
              : 'Send Verification Code & Link'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleConfirmCode} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-content-secondary">
            <span>
              {isBangla ? 'প্রাপক: ' : 'Sent to: '}
              <strong className="text-content-primary">{email}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('input');
                setCode('');
                setErrorMsg(null);
              }}
              className="text-green-700 dark:text-lime-400 hover:underline cursor-pointer"
            >
              {isBangla ? 'ইমেইল পরিবর্তন করুন' : 'Change email'}
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-content-secondary mb-1">
              {isBangla ? '৬ সংখ্যার ভেরিফিকেশন কোড' : '6-Digit Verification Code'}
            </label>
            <Input
              type="text"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              required
              className="text-center tracking-widest text-xl font-bold font-mono"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={isLoading}
            className="w-full"
          >
            {isLoading
              ? isBangla
                ? 'যাচাই হচ্ছে...'
                : 'Verifying...'
              : isBangla
              ? 'ইমেইল যাচাই সম্পন্ন করুন'
              : 'Verify Email'}
          </Button>

          <div className="text-center">
            {countdown > 0 ? (
              <span className="text-xs text-content-secondary">
                {isBangla
                  ? `${countdown} সেকেন্ড পর পুনরায় পাঠানো যাবে`
                  : `Resend available in ${countdown}s`}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleRequestVerification()}
                disabled={isLoading}
                className="text-xs font-semibold text-green-700 dark:text-lime-400 hover:underline cursor-pointer"
              >
                {isBangla ? 'আবার কোড পাঠান' : 'Resend Code'}
              </button>
            )}
          </div>
        </form>
      )}
    </Card>
  );
}
