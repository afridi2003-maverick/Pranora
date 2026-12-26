'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { confirmEmailVerification } from '@pranora/api';
import { Button, Card, Mail, CheckCircle2, AlertTriangle } from '@pranora/ui';
import { useSession } from '../../../hooks/useSession';
import { dashboardPath } from '../../../lib/auth-redirect';
import { authErrorMessage } from '../../../lib/authErrors';
import { EmailVerificationCard } from '../../../features/auth/EmailVerificationCard';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';
  const { t, locale, isBangla } = useLocale();
  const { supabase, isConfigured, refreshSession } = useSession();

  const [linkState, setLinkState] = useState<'idle' | 'verifying' | 'verified' | 'error'>(
    token ? 'verifying' : 'idle'
  );
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    async function verifyFromToken() {
      setLinkState('verifying');
      try {
        const res = await confirmEmailVerification(isConfigured ? supabase : null, {
          token,
        });
        if (!res.success) {
          if (!cancelled) {
            setLinkState('error');
            setLinkError(authErrorMessage(t, res.code ?? 'link_invalid'));
          }
          return;
        }

        if (isConfigured) {
          await refreshSession();
        }
        if (!cancelled) {
          setVerifiedEmail(res.email ?? null);
          setLinkState('verified');
        }
      } catch (err) {
        if (!cancelled) {
          setLinkState('error');
          console.error('Email link failed', err);
          setLinkError(authErrorMessage(t));
        }
      }
    }

    void verifyFromToken();
    return () => {
      cancelled = true;
    };
  }, [token, isConfigured, supabase, refreshSession, t]);

  if (token) {
    return (
      <main className="min-h-[70vh] flex items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md p-6 sm:p-8 text-center space-y-4">
          {linkState === 'verifying' && (
            <>
              <div className="text-4xl animate-pulse"><Mail className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
              <h1 className="text-xl font-bold text-content-primary">
                {isBangla ? 'ইমেইল যাচাই হচ্ছে...' : 'Verifying Your Email...'}
              </h1>
              <p className="text-sm text-content-secondary">
                {isBangla
                  ? 'অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।'
                  : 'Please wait while we confirm your email link.'}
              </p>
            </>
          )}

          {linkState === 'verified' && (
            <>
              <div className="text-4xl"><CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
              <h1 className="text-xl font-bold text-accent">
                {isBangla ? 'ইমেইল যাচাই সম্পন্ন হয়েছে!' : 'Email Verified!'}
              </h1>
              {verifiedEmail && (
                <p className="text-sm font-mono text-content-primary">{verifiedEmail}</p>
              )}
              <p className="text-sm text-content-secondary">
                {isBangla
                  ? 'আপনার ইমেইল ঠিকানা সফলভাবে নিশ্চিত করা হয়েছে।'
                  : 'Your email address has been confirmed and linked safely.'}
              </p>
              <div className="pt-2 flex flex-col gap-2">
                <Link href={dashboardPath(locale)}>
                  <Button variant="primary" size="md" className="w-full">
                    {t('dash-core:openDashboard')}
                  </Button>
                </Link>
              </div>
            </>
          )}

          {linkState === 'error' && (
            <>
              <div className="text-4xl"><AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
              <h1 className="text-xl font-bold text-danger">
                {isBangla ? 'যাচাইকরণ ব্যর্থ হয়েছে' : 'Verification Failed'}
              </h1>
              <p className="text-sm text-content-secondary">
                {linkError}
              </p>
              <div className="pt-2 flex flex-col gap-2">
                <Link href={`/${locale}/verify-email`}>
                  <Button variant="primary" size="md" className="w-full">
                    {isBangla ? 'নতুন কোড বা লিংক নিন' : 'Request New Code / Link'}
                  </Button>
                </Link>
              </div>
            </>
          )}
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <span className="text-3xl inline-block mb-1"><Mail className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></span>
          <h1 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'ইমেইল নিশ্চিতকরণ' : 'Verify Your Email'}
          </h1>
          <p className="text-xs sm:text-sm text-content-secondary mt-1">
            {isBangla
              ? '৬ সংখ্যার কোড অথবা ভেরিফিকেশন লিংক ব্যবহার করে ইমেইল যাচাই করুন'
              : 'Confirm your email address using a 6-digit code or verification link'}
          </p>
        </div>

        <EmailVerificationCard />
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[70vh] flex items-center justify-center px-4">
          <div className="text-sm text-content-secondary">Loading...</div>
        </main>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
