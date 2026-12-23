'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  Input,
  Phone,
  Mail,
  Lock,
  CheckCircle2,
  AlertCircle,
} from '@pranora/ui';
import {
  normalizeBdPhone,
  signInWithPhoneOtp,
  verifyPhoneOtp,
} from '@pranora/api';
import { emailSchema, phoneSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { authErrorMessage, authLimitMessage } from '../../../../lib/authErrors';
import { useToast } from '../../../../components/ToastProvider';
import { safeNextPath } from '../../../../lib/auth-redirect';

type FieldErrors = Partial<Record<'phone' | 'otp', string>>;

export default function LoginPage() {
  const router = useRouter();
  const { t, locale, isBangla } = useLocale();
  const {
    supabase,
    isConfigured,
    isAuthenticated,
    isDemoLoginEnabled,
    signInDemo,
    refreshSession,
  } = useSession();
  const { showToast } = useToast();

  const [phone, setPhone] = useState('');
  const [otpToken, setOtpToken] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [step, setStep] = useState<'input' | 'verify' | 'email'>('input');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const getDestination = () =>
    safeNextPath(new URLSearchParams(window.location.search).get('next'), `/${locale}/pets`);

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(getDestination());
    }
  }, [isAuthenticated, locale, router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (errorMsg) setErrorMsg(null);
  };

  const handleDemoLogin = () => {
    signInDemo();
    showToast({
      type: 'success',
      message: isBangla
        ? 'ডেমো মোডে লগইন হয়েছে (নমুনা ডেটা)'
        : 'Signed in as Demo User (sample data)',
    });
    router.push(getDestination());
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const normalized = normalizeBdPhone(phone);
    const validation = phoneSchema.safeParse(normalized);
    if (!validation.success) {
      const msg = isBangla
        ? 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678 বা +8801712345678)'
        : 'Enter a valid Bangladeshi phone number (e.g. 01712345678 or +8801712345678)';
      setFieldErrors({ phone: msg });
      setErrorMsg(msg);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const limited = await authLimitMessage(t, phone);
      if (limited) {
        setErrorMsg(limited);
        return;
      }

      const res = await signInWithPhoneOtp(supabase, phone);

      if (!res.success) {
        setErrorMsg(authErrorMessage(t, res.code));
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
      console.error('Sign-in failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (otpToken.length !== 6) {
      const msg = isBangla ? '৬ সংখ্যার সঠিক OTP কোড দিন' : 'Enter 6-digit OTP code';
      setFieldErrors({ otp: msg });
      setErrorMsg(msg);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const limited = await authLimitMessage(t, phone);
      if (limited) {
        setErrorMsg(limited);
        return;
      }

      const res = await verifyPhoneOtp(supabase, phone, otpToken);

      if (!res.success) {
        setErrorMsg(authErrorMessage(t, res.code));
        return;
      }

      await refreshSession();
      showToast({
        type: 'success',
        message: isBangla ? 'সফলভাবে লগইন হয়েছে!' : 'Successfully signed in!',
      });
      router.push(getDestination());
    } catch (err) {
      console.error('Sign-in failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const address = email.trim().toLowerCase();
    if (!emailSchema.safeParse(address).success || !password) {
      setErrorMsg(t('auth:errors.badLogin'));
      return;
    }

    setIsLoading(true);
    try {
      const limited = await authLimitMessage(t, address);
      if (limited) {
        setErrorMsg(limited);
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email: address, password });
      if (error) {
        setErrorMsg(authErrorMessage(t, error.code ?? 'invalid_credentials'));
        return;
      }
      await refreshSession();
      router.push(getDestination());
    } catch (err) {
      console.error('Sign-in failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  const switchTo = (next: 'input' | 'email') => {
    setStep(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    setFieldErrors({});
  };

  return (
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <span className="text-4xl mb-2 inline-block" aria-hidden="true">
            🐾
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-green-800 dark:text-lime-400">
            {isBangla ? 'প্রাণোরায় লগইন করুন' : 'Sign In to Pranora'}
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            {isBangla
              ? 'আপনার পোষা প্রাণীর যত্ন পরিচালনা করতে লগইন করুন'
              : 'Sign in to manage and care for your pets'}
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {!isConfigured && (
            <div className="p-3 mb-5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isBangla
                  ? 'লোকাল মোড: Supabase কী কনফিগার করা নেই (.env.local)। রিয়েল OTP পেতে Supabase সংযুক্ত করুন।'
                  : 'Local mode: Supabase credentials are using placeholders in .env.local. Configure real keys for live OTP.'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 mb-5 text-sm text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-200 rounded-lg border border-red-200 dark:border-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3 mb-5 text-sm text-green-700 bg-green-50 dark:bg-green-900/30 dark:text-green-200 rounded-lg border border-green-200 dark:border-green-800 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleEmailSignIn} noValidate className="space-y-4">
              <Input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                label={t('auth:signup.emailLabel')}
                placeholder={t('auth:signup.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
              />
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                label={t('auth:signup.passwordLabel')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<Lock className="w-4 h-4" />}
              />
              <Button type="submit" variant="primary" size="lg" disabled={isLoading} isFullWidth>
                {isLoading ? t('auth:login.signingIn') : t('auth:login.signIn')}
              </Button>
              <Link
                href={`/${locale}/forgot-password`}
                className="flex min-h-[48px] items-center justify-center text-sm font-semibold text-green-700 dark:text-lime-400 hover:underline"
              >
                {t('auth:login.forgot')}
              </Link>
            </form>
          ) : step === 'input' ? (
            <form onSubmit={handleSendOtp} noValidate className="space-y-4">
              <Input
                id="login-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                label={`${isBangla ? 'মোবাইল নম্বর' : 'Mobile Number'} *`}
                placeholder="01712345678"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                leftIcon={<Phone className="w-4 h-4" />}
                error={fieldErrors.phone}
                helperText={
                  isBangla
                    ? 'আমরা এই নম্বরে ৬ সংখ্যার একটি OTP পাঠাব'
                    : 'We will send a 6-digit OTP to this number'
                }
                className="font-mono text-base"
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isLoading}
                isFullWidth
                className="mt-2"
              >
                {isLoading
                  ? isBangla
                    ? 'পাঠানো হচ্ছে...'
                    : 'Sending...'
                  : isBangla
                  ? 'OTP কোড পাঠান'
                  : 'Send OTP Code'}
              </Button>

              {isDemoLoginEnabled && (
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-full border border-stroke-medium bg-transparent hover:bg-app-elevated text-sm font-semibold text-content-primary transition-colors cursor-pointer"
                >
                  {isBangla ? 'ডেমো লগইন' : 'Demo Login'}
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
              <div className="flex items-center justify-between text-xs text-content-secondary">
                <span>{phone}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('input');
                    setOtpToken('');
                    setFieldErrors({});
                    setErrorMsg(null);
                  }}
                  className="font-semibold text-green-700 dark:text-lime-400 hover:underline cursor-pointer"
                >
                  {isBangla ? 'পরিবর্তন করুন' : 'Change'}
                </button>
              </div>

              <Input
                id="login-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                label={`${isBangla ? 'OTP কোড লিখুন' : 'Enter OTP Code'} *`}
                placeholder="••••••"
                value={otpToken}
                onChange={(e) => {
                  setOtpToken(e.target.value.replace(/\D/g, ''));
                  clearFieldError('otp');
                }}
                leftIcon={<Lock className="w-4 h-4" />}
                error={fieldErrors.otp}
                className="text-center tracking-widest text-xl font-bold font-mono"
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isLoading}
                isFullWidth
                className="mt-2"
              >
                {isLoading
                  ? isBangla
                    ? 'যাচাই হচ্ছে...'
                    : 'Verifying...'
                  : isBangla
                  ? 'যাচাই করুন ও প্রবেশ করুন'
                  : 'Verify & Sign In'}
              </Button>

              <div className="text-center pt-1">
                {countdown > 0 ? (
                  <span className="text-xs text-content-secondary">
                    {isBangla
                      ? `${countdown} সেকেন্ড পর পুনরায় কোড পাঠানো যাবে`
                      : `Resend code in ${countdown}s`}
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

          {step !== 'verify' && (
            <button
              type="button"
              onClick={() => switchTo(step === 'email' ? 'input' : 'email')}
              className="mt-3 w-full min-h-[48px] text-sm font-semibold text-green-700 dark:text-lime-400 hover:underline cursor-pointer"
            >
              {step === 'email' ? t('auth:login.usePhone') : t('auth:login.useEmail')}
            </button>
          )}

          <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
            <span>{isBangla ? 'নতুন ব্যবহারকারী?' : "Don't have an account?"} </span>
            <Link
              href={`/${locale}/signup`}
              className="font-semibold text-green-700 dark:text-lime-400 hover:underline"
            >
              {isBangla ? 'সাইন আপ' : 'Sign Up'}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
