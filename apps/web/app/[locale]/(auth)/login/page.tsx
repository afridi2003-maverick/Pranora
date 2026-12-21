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
  signInWithEmailOtp,
  signInWithPhoneOtp,
  verifyEmailOtp,
  verifyPhoneOtp,
} from '@pranora/api';
import { phoneSchema, emailSchema } from '@pranora/validation';
import { useSession } from '../../../../hooks/useSession';
import { useToast } from '../../../../components/ToastProvider';

type FieldErrors = Partial<Record<'phone' | 'email' | 'otp', string>>;

export default function LoginPage() {
  const router = useRouter();
  const { locale, isBangla } = useLocale();
  const { supabase, isConfigured, isAuthenticated, refreshSession } = useSession();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<'phone' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [otpToken, setOtpToken] = useState('');

  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(`/${locale}`);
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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (activeTab === 'phone') {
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
    } else {
      const validation = emailSchema.safeParse(email);
      if (!validation.success) {
        const msg = isBangla ? 'সঠিক ইমেইল ঠিকানা দিন' : 'Enter a valid email address';
        setFieldErrors({ email: msg });
        setErrorMsg(msg);
        return;
      }
    }

    setFieldErrors({});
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
      const msg = isBangla ? '৬ সংখ্যার সঠিক OTP কোড দিন' : 'Enter 6-digit OTP code';
      setFieldErrors({ otp: msg });
      setErrorMsg(msg);
      return;
    }

    setFieldErrors({});
    setIsLoading(true);
    try {
      const res =
        activeTab === 'phone'
          ? await verifyPhoneOtp(supabase, phone, otpToken)
          : await verifyEmailOtp(supabase, email, otpToken);

      if (!res.success) {
        setErrorMsg(
          res.error || (isBangla ? 'OTP যাচাই সফল হয়নি।' : 'OTP verification failed.')
        );
        return;
      }

      await refreshSession();
      showToast({
        type: 'success',
        message: isBangla ? 'সফলভাবে লগইন হয়েছে!' : 'Successfully signed in!',
      });
      router.push(`/${locale}`);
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
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        {/* Brand header — matches Sign Up page */}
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

          {step === 'input' && (
            <div className="grid grid-cols-2 gap-1.5 p-1 mb-5 rounded-lg bg-app-elevated border border-stroke-subtle">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('phone');
                  setFieldErrors({});
                  setErrorMsg(null);
                }}
                className={`py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'phone'
                    ? 'bg-app-card text-green-800 dark:text-lime-400 shadow-sm border border-stroke-subtle'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBangla ? 'ফোন নম্বর' : 'Phone Number'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('email');
                  setFieldErrors({});
                  setErrorMsg(null);
                }}
                className={`py-2 px-3 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'email'
                    ? 'bg-app-card text-green-800 dark:text-lime-400 shadow-sm border border-stroke-subtle'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBangla ? 'ইমেইল' : 'Email'}</span>
              </button>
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

          {step === 'input' ? (
            <form onSubmit={handleSendOtp} noValidate className="space-y-4">
              {activeTab === 'phone' ? (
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
              ) : (
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  label={`${isBangla ? 'ইমেইল ঠিকানা' : 'Email Address'} *`}
                  placeholder="user@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  leftIcon={<Mail className="w-4 h-4" />}
                  error={fieldErrors.email}
                />
              )}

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
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
              <div className="flex items-center justify-between text-xs text-content-secondary">
                <span>
                  {activeTab === 'phone' ? phone : email}
                </span>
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

          <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
            <span>{isBangla ? 'নতুন ব্যবহারকারী?' : "Don't have an account?"} </span>
            <Link
              href={`/${locale}/signup`}
              className="font-semibold text-green-700 dark:text-lime-400 hover:underline"
            >
              {isBangla ? 'অ্যাকাউন্ট তৈরি করুন' : 'Sign Up'}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
