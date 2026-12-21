'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { useSession } from '../../../../hooks/useSession';

function getSafeNextPath(nextParam: string | null, fallbackPath: string): string {
  if (!nextParam) return fallbackPath;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallbackPath;
  }
  return trimmed;
}

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, isBangla } = useLocale();
  const { supabase, isConfigured, refreshSession } = useSession();

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function completeAuthCallback() {
      const urlError = searchParams.get('error_description') || searchParams.get('error');
      if (urlError) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(urlError);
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
      const nextPath = getSafeNextPath(searchParams.get('next'), `/${locale}`);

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
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err instanceof Error
              ? err.message
              : isBangla
              ? 'অথেনটিকেশন সম্পন্ন করা যায়নি।'
              : 'Could not complete authentication.'
          );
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
            <div className="text-4xl animate-pulse">🔐</div>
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
            <div className="text-4xl">✅</div>
            <h1 className="text-xl font-bold text-green-700 dark:text-lime-400">
              {isBangla ? 'যাচাইকরণ সফল হয়েছে!' : 'Authentication Verified!'}
            </h1>
            <p className="text-sm text-content-secondary">
              {isBangla
                ? 'আপনাকে ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...'
                : 'Redirecting you to your account...'}
            </p>
            <Link href={`/${locale}`}>
              <Button variant="primary" size="md" className="w-full mt-2">
                {isBangla ? 'হোমে যান' : 'Go to Home'}
              </Button>
            </Link>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="text-4xl">⚠️</div>
            <h1 className="text-xl font-bold text-red-600 dark:text-red-400">
              {isBangla ? 'লগইন সম্পন্ন হয়নি' : 'Authentication Failed'}
            </h1>
            <p className="text-sm text-content-secondary">
              {errorMsg ||
                (isBangla
                  ? 'লিংকটির মেয়াদ শেষ হয়ে গেছে বা এটি সঠিক নয়।'
                  : 'The link may have expired or is invalid.')}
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
