'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import {
  normalizeBdPhone,
  signInWithEmailOtp,
  signInWithPhoneOtp,
  verifyEmailOtp,
  verifyPhoneOtp,
} from '@pranora/api';
import { phoneSchema, emailSchema, loginPasswordSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { useToast } from '../../../../components/ToastProvider';

function safeNextPath(nextParam: string | null, fallback: string): string {
  if (!nextParam) return fallback;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return fallback;
  return trimmed;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale, setLocale, isBangla } = useLocale();
  const { supabase, isConfigured, isAuthenticated, isAdmin, refreshSession } = useSession();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'password' | 'phone' | 'email_otp'>('password');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpToken, setOtpToken] = useState('');

  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      const nextUrl = safeNextPath(
        searchParams.get('next'),
        isAdmin ? `/${locale}/admin` : `/${locale}`
      );
      router.replace(nextUrl);
    }
  }, [isAuthenticated, isAdmin, locale, router, searchParams]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsed = loginPasswordSchema.safeParse({
      email: email.trim().toLowerCase(),
      password,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Enter a valid email and password.');
      return;
    }

    setIsLoading(true);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(parsed.data),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        user?: { role?: 'user' | 'admin' };
      };

      if (!resp.ok || !json.success) {
        setErrorMsg(json.error || (isBangla ? 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।' : 'Invalid credentials.'));
        return;
      }

      await refreshSession();
      showToast({
        type: 'success',
        message: isBangla ? 'সফলভাবে লগইন হয়েছে!' : 'Signed in successfully!',
      });
      const target = safeNextPath(
        searchParams.get('next'),
        json.user?.role === 'admin' ? `/${locale}/admin` : `/${locale}`
      );
      router.replace(target);
    } catch {
      setErrorMsg(isBangla ? 'সার্ভারের সাথে সংযোগ করা যায়নি।' : 'Unable to reach auth server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (activeTab === 'phone') {
      const normalized = normalizeBdPhone(phone);
      const validation = phoneSchema.safeParse(normalized);
      if (!validation.success) {
        setErrorMsg(
          isBangla
            ? 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678)'
            : 'Enter a valid Bangladeshi phone number (e.g. 01712345678)'
        );
        return;
      }
    } else {
      const validation = emailSchema.safeParse(email);
      if (!validation.success) {
        setErrorMsg(isBangla ? 'সঠিক ইমেইল ঠিকানা দিন' : 'Enter a valid email address');
        return;
      }
    }

    setIsLoading(true);
    try {
      const res =
        activeTab === 'phone'
          ? await signInWithPhoneOtp(supabase, phone)
          : await signInWithEmailOtp(supabase, email);

      if (!res.success) {
        setErrorMsg(
          res.error ||
            (isBangla ? 'OTP পাঠানো যায়নি, আবার চেষ্টা করুন।' : 'Could not send OTP. Please try again.')
        );
        return;
      }

      setStep('verify');
      setCountdown(60);
      setSuccessMsg(
        isBangla
          ? 'আপনার কোড পাঠানো হয়েছে। ৫ মিনিটের মধ্যে ব্যবহার করুন।'
          : 'OTP code has been sent. Valid for 5 minutes.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBangla
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি।'
          : 'Unable to reach authentication server.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (otpToken.length !== 6) {
      setErrorMsg(isBangla ? '৬ সংখ্যার সঠিক OTP কোড দিন' : 'Enter 6-digit OTP code');
      return;
    }

    setIsLoading(true);
    try {
      const res =
        activeTab === 'phone'
          ? await verifyPhoneOtp(supabase, phone, otpToken)
          : await verifyEmailOtp(supabase, email, otpToken);

      if (!res.success) {
        setErrorMsg(res.error || (isBangla ? 'OTP যাচাই সফল হয়নি।' : 'OTP verification failed.'));
        return;
      }

      if (res.session?.access_token) {
        await fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ supabaseAccessToken: res.session.access_token }),
        });
      }

      await refreshSession();
      showToast({
        type: 'success',
        message: isBangla ? 'সফলভাবে লগইন হয়েছে!' : 'Successfully signed in!',
      });
      router.replace(safeNextPath(searchParams.get('next'), `/${locale}`));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isBangla
          ? 'যাচাইকরণে সমস্যা হয়েছে।'
          : 'Verification failed.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 bg-app-bg">
      <div className="w-full max-w-md space-y-5">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setLocale(isBangla ? 'en' : 'bn')}
            className="px-3 py-1 rounded-full border border-stroke-subtle bg-app-card text-xs font-semibold text-content-primary cursor-pointer"
          >
            {isBangla ? 'English' : 'বাংলা'}
          </button>
        </div>

        <div className="text-center">
          <span className="text-4xl mb-2 inline-block">🐾</span>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-800 dark:text-lime-400">
            {isBangla ? 'প্রাণোরায় স্বাগতম' : 'Welcome to Pranora'}
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            {isBangla
              ? 'সেবা ব্যবহার করতে লগইন বা নতুন অ্যাকাউন্ট তৈরি করুন'
              : 'Sign in or create an account to access Pranora'}
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {step === 'input' && (
            <div className="flex border-b border-stroke-subtle mb-5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('password');
                  setErrorMsg(null);
                }}
                className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'password'
                    ? 'border-green-600 text-green-700 dark:text-lime-400'
                    : 'border-transparent text-content-secondary hover:text-content-primary'
                }`}
              >
                🔐 {isBangla ? 'পাসওয়ার্ড' : 'Password'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('phone');
                  setErrorMsg(null);
                }}
                className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'phone'
                    ? 'border-green-600 text-green-700 dark:text-lime-400'
                    : 'border-transparent text-content-secondary hover:text-content-primary'
                }`}
              >
                📱 {isBangla ? 'ফোন OTP' : 'Phone OTP'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('email_otp');
                  setErrorMsg(null);
                }}
                className={`flex-1 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'email_otp'
                    ? 'border-green-600 text-green-700 dark:text-lime-400'
                    : 'border-transparent text-content-secondary hover:text-content-primary'
                }`}
              >
                ✉️ {isBangla ? 'ইমেইল OTP' : 'Email OTP'}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 mb-4 text-sm text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-200 rounded-lg border border-red-200 dark:border-red-800">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3 mb-4 text-sm text-green-700 bg-green-50 dark:bg-green-900/30 dark:text-green-200 rounded-lg border border-green-200 dark:border-green-800">
              {successMsg}
            </div>
          )}

          {activeTab === 'password' ? (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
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

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-content-secondary">
                    {isBangla ? 'পাসওয়ার্ড' : 'Password'}
                  </label>
                  <Link
                    href={`/${locale}/forgot-password`}
                    className="text-xs text-green-700 dark:text-lime-400 hover:underline"
                  >
                    {isBangla ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                  </Link>
                </div>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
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
                    ? 'লগইন হচ্ছে...'
                    : 'Signing in...'
                  : isBangla
                  ? 'লগইন করুন'
                  : 'Sign In'}
              </Button>
            </form>
          ) : step === 'input' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              {!isConfigured && (
                <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-200 text-xs">
                  {isBangla
                    ? 'OTP লগইন-এর জন্য Supabase প্রয়োজন; লোকাল মোডে ইমেইল+পাসওয়ার্ড ট্যাব ব্যবহার করুন।'
                    : 'Supabase is required for OTP login. Use the Password tab in local mode.'}
                </div>
              )}
              {activeTab === 'phone' ? (
                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1">
                    {isBangla ? 'মোবাইল নম্বর' : 'Mobile Number'}
                  </label>
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01712345678"
                    required
                    className="font-mono text-base"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-content-secondary mb-1">
                    {isBangla ? 'ইমেইল ঠিকানা' : 'Email Address'}
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@example.com"
                    required
                  />
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isLoading || !isConfigured}
                className="w-full"
              >
                {isLoading
                  ? isBangla
                    ? 'পাঠানো হচ্ছে...'
                    : 'Sending...'
                  : isBangla
                  ? 'OTP কোড পাঠান'
                  : 'Send OTP Code'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-content-secondary">
                  {isBangla ? 'OTP কোড লিখুন' : 'Enter OTP Code'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setStep('input');
                    setOtpToken('');
                    setErrorMsg(null);
                  }}
                  className="text-xs text-green-600 dark:text-lime-400 hover:underline cursor-pointer"
                >
                  {isBangla ? 'পরিবর্তন করুন' : 'Change'}
                </button>
              </div>
              <Input
                type="text"
                maxLength={6}
                value={otpToken}
                onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, ''))}
                placeholder="••••••"
                required
                className="text-center tracking-widest text-xl font-bold font-mono"
              />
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
                  ? 'যাচাই করুন ও প্রবেশ করুন'
                  : 'Verify & Sign In'}
              </Button>
              <div className="text-center mt-2">
                {countdown > 0 ? (
                  <span className="text-xs text-content-secondary">
                    {isBangla ? `${countdown} সেকেন্ড পর` : `Resend in ${countdown}s`}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    className="text-xs font-semibold text-green-700 dark:text-lime-400 hover:underline cursor-pointer"
                  >
                    {isBangla ? 'আবার OTP পাঠান' : 'Resend OTP'}
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-stroke-subtle text-center text-xs text-content-secondary">
            {isBangla ? 'নতুন ব্যবহারকারী?' : "Don't have an account?"}{' '}
            <Link
              href={`/${locale}/register`}
              className="font-semibold text-green-700 dark:text-lime-400 hover:underline"
            >
              {isBangla ? 'রেজিস্ট্রেশন করুন' : 'Create Account'}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-app-bg">
          <div className="text-sm text-content-secondary">Loading...</div>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
