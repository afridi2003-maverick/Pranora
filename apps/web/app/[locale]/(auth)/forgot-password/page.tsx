'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { emailSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { authErrorMessage, authLimitMessage } from '../../../../lib/authErrors';

export default function ForgotPasswordPage() {
  const { t, locale, isBangla } = useLocale();
  const { supabase } = useSession();

  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setErrorMsg(isBangla ? 'সঠিক ইমেইল ঠিকানা দিন।' : 'Please enter a valid email address.');
      return;
    }

    setIsLoading(true);
    try {
      const limited = await authLimitMessage(t, email);
      if (limited) {
        setErrorMsg(limited);
        return;
      }

      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/${locale}/reset-password`
          : undefined;

      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo,
      });

      if (error) {
        setErrorMsg(authErrorMessage(t, error.code));
        return;
      }

      setSent(true);
    } catch (err) {
      console.error('Password reset request failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12 bg-app-bg">
      <Card className="w-full max-w-md p-6 sm:p-8 space-y-6 border border-stroke-subtle bg-app-card">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'পাসওয়ার্ড রিসেট করুন' : 'Reset Password'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'আপনার ইমেইল দিন, আমরা পাসওয়ার্ড রিসেট লিংক পাঠাব।'
              : 'Enter your email and we will send you a password reset link.'}
          </p>
        </div>

        {sent ? (
          <div className="rounded-xl border border-accent/40 bg-app-tinted p-4 text-center space-y-3">
            <p className="text-sm font-medium text-content-primary">
              {isBangla
                ? 'এই ইমেইলে কোনো অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার দেখুন।'
                : 'If this email has an account, a reset link is on its way. Check your inbox and spam folder.'}
            </p>
            <Link href={`/${locale}/login`} className="inline-block text-sm font-semibold text-accent hover:underline">
              {isBangla ? 'লগইনে ফিরে যান' : 'Back to Sign In'}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label={isBangla ? 'ইমেইল' : 'Email'}
              type="email"
              value={email}
              onChange={(e: any) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
            />

            {errorMsg && (
              <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-sm text-red-700 dark:text-red-200" role="alert">
                {errorMsg}
              </div>
            )}

            <Button type="submit" variant="primary" disabled={isLoading} className="w-full">
              {isLoading
                ? isBangla
                  ? 'পাঠানো হচ্ছে...'
                  : 'Sending...'
                : isBangla
                  ? 'রিসেট লিংক পাঠান'
                  : 'Send Reset Link'}
            </Button>

            <div className="text-center text-xs text-content-secondary pt-2">
              <Link href={`/${locale}/login`} className="text-accent font-semibold hover:underline">
                {isBangla ? 'লগইনে ফিরে যান' : 'Back to Sign In'}
              </Link>
            </div>
          </form>
        )}
      </Card>
    </main>
  );
}
