'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Lock, CheckCircle2, AlertTriangle } from '@pranora/ui';
import { useSession } from '../../../../hooks/useSession';
import { dashboardPath, safeNextPath } from '../../../../lib/auth-redirect';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale, isBangla } = useLocale();
  const { supabase, isConfigured, refreshSession } = useSession();

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');

  useEffect(() => {
    let cancelled = false;

    async function completeAuthCallback() {
      const urlError = searchParams.get('error_description') || searchParams.get('error');
      if (urlError) {
        if (!cancelled) {
          setStatus('error');
        }
        return;
      }

      const code = searchParams.get('code');
      const tokenHash = searchParams.get('token_hash');
      const rawType = searchParams.get('type');
      const allowedOtpTypes = [
        'signup',
        'invite',
        'magiclink',
        'recovery',
        'email_change',
        'email',
      ] as const;
      const otpType = allowedOtpTypes.find((t) => t === rawType) ?? null;
      const nextPath = safeNextPath(
        searchParams.get('next'),
        otpType === 'recovery' ? `/${locale}/reset-password` : dashboardPath(locale)
      );

      if (!isConfigured) {
        if (!cancelled) {
          setStatus('success');
        }
        return;
      }

      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash && otpType) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
          });
          if (error) throw error;
        } else {
          // Session might already be hydrated via URL hash
          await supabase.auth.getSession();
        }

        await refreshSession();
        if (!cancelled) {
          setStatus('success');
          router.replace(nextPath);
        }
      } catch (err) {
        console.error('Sign-in link failed', err);
        if (!cancelled) {
          setStatus('error');
        }
      }
    }

    void completeAuthCallback();
    return () => {
      cancelled = true;
    };
  }, [searchParams, supabase, isConfigured, refreshSession, locale, isBangla, router]);

  return (
    <main className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md p-6 sm:p-8 text-center space-y-4">
        {status === 'verifying' && (
          <>
            <div className="text-4xl animate-pulse"><Lock className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
            <h1 className="text-xl font-bold text-content-primary">
              {isBangla ? 'সেশন যাচাই হচ্ছে...' : 'Completing Sign-In...'}
            </h1>
            <p className="text-sm text-content-secondary">
              {isBangla
                ? 'অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।'
                : 'Please wait while we verify your authentication callback.'}
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="text-4xl"><CheckCircle2 className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
            <h1 className="text-xl font-bold text-accent">
              {isBangla ? 'যাচাইকরণ সফল হয়েছে!' : 'Authentication Verified!'}
            </h1>
            <p className="text-sm text-content-secondary">
              {isBangla
                ? 'আপনাকে ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...'
                : 'Redirecting you to your account...'}
            </p>
            <Link href={dashboardPath(locale)}>
              <Button variant="primary" size="md" className="w-full mt-2">
                {t('dash-core:openDashboard')}
              </Button>
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="text-4xl"><AlertTriangle className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
            <h1 className="text-xl font-bold text-danger">
              {isBangla ? 'লগইন সম্পন্ন হয়নি' : 'Authentication Failed'}
            </h1>
            <p className="text-sm text-content-secondary">
              {isBangla
                  ? 'লিংকটির মেয়াদ শেষ হয়ে গেছে বা এটি সঠিক নয়।'
                  : 'The link may have expired or is invalid.'}
            </p>
            <Link href={`/${locale}/login`}>
              <Button variant="primary" size="md" className="w-full mt-2">
                {isBangla ? 'লগইনে ফিরে যান' : 'Back to Sign In'}
              </Button>
            </Link>
          </>
        )}
      </Card>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[70vh] flex items-center justify-center px-4">
          <div className="text-sm text-content-secondary">Verifying...</div>
        </main>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
