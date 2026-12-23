'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { emailSchema, resetPasswordSchema } from '@pranora/validation';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { locale, isBangla } = useLocale();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) {
      setErrorMsg(isBangla ? 'সঠিক ইমেইল দিন।' : 'Enter a valid email address.');
      return;
    }

    setIsLoading(true);
    try {
      const resp = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request', email: parsed.data, locale }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        demoCode?: string;
        error?: string;
      };
      if (!resp.ok || !json.success) {
        setErrorMsg(json.error || 'Could not initiate password reset.');
        return;
      }

      setDemoCode(json.demoCode ?? null);
      setStep('reset');
      setInfoMsg(
        json.message ||
          (isBangla
            ? 'রিসেট কোড পাঠানো হয়েছে।'
            : 'If an account exists, a 6-digit reset code was sent.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const parsed = resetPasswordSchema.safeParse({
      email: email.trim().toLowerCase(),
      code: code.trim(),
      newPassword,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Invalid reset details.');
      return;
    }

    setIsLoading(true);
    try {
      const resp = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', ...parsed.data }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!resp.ok || !json.success) {
        setErrorMsg(json.error || 'Password reset failed.');
        return;
      }

      router.replace(`/${locale}/login`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-app-bg">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <span className="text-4xl mb-2 inline-block">🔑</span>
          <h1 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'পাসওয়ার্ড পুনরুদ্ধার' : 'Reset Password'}
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            {isBangla
              ? 'আপনার ইমেইলে ৬ সংখ্যার রিসেট কোড নিন'
              : 'Receive a 6-digit recovery code by email'}
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card border border-stroke-subtle rounded-xl space-y-4">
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

          {demoCode && (
            <div className="p-3 rounded-lg border border-dashed border-green-600/50 bg-app-elevated text-xs">
              Local Dev Reset Code: <strong className="font-mono">{demoCode}</strong>
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequestCode} className="space-y-4">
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

              <Button type="submit" variant="primary" size="lg" disabled={isLoading} className="w-full">
                {isLoading
                  ? isBangla
                    ? 'পাঠানো হচ্ছে...'
                    : 'Sending...'
                  : isBangla
                  ? 'রিসেট কোড পাঠান'
                  : 'Send Reset Code'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  {isBangla ? '৬ সংখ্যার কোড' : '6-Digit Reset Code'}
                </label>
                <Input
                  type="text"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••••"
                  required
                  className="text-center tracking-widest font-mono text-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-content-secondary mb-1">
                  {isBangla ? 'নতুন পাসওয়ার্ড' : 'New Password'}
                </label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>

              <Button type="submit" variant="primary" size="lg" disabled={isLoading} className="w-full">
                {isLoading
                  ? isBangla
                    ? 'আপডেট হচ্ছে...'
                    : 'Updating...'
                  : isBangla
                  ? 'পাসওয়ার্ড পরিবর্তন করুন'
                  : 'Reset Password'}
              </Button>
            </form>
          )}

          <div className="pt-3 border-t border-stroke-subtle text-center text-xs">
            <Link
              href={`/${locale}/login`}
              className="text-green-700 dark:text-lime-400 font-semibold hover:underline"
            >
              ← {isBangla ? 'লগইনে ফিরে যান' : 'Back to Sign In'}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
