'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { registerSchema } from '@pranora/validation';
import { normalizeBdPhone } from '@pranora/api';
import { useSession } from '../../../../hooks/useSession';
import { useToast } from '../../../../components/ToastProvider';

export default function RegisterPage() {
  const router = useRouter();
  const { locale, setLocale, isBangla } = useLocale();
  const { isAuthenticated, refreshSession } = useSession();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(`/${locale}`);
    }
  }, [isAuthenticated, locale, router]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg(isBangla ? 'পাসওয়ার্ড দুটি মেলেনি।' : 'Passwords do not match.');
      return;
    }

    const normalizedPhone = phone.trim() ? normalizeBdPhone(phone.trim()) : '';
    const parsed = registerSchema.safeParse({
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: normalizedPhone,
      password,
    });

    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check your registration details.');
      return;
    }

    setIsLoading(true);
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(parsed.data),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };

      if (!resp.ok || !json.success) {
        setErrorMsg(
          json.error || (isBangla ? 'অ্যাকাউন্ট তৈরি করা যায়নি।' : 'Registration failed.')
        );
        return;
      }

      await refreshSession();
      showToast({
        type: 'success',
        message: isBangla ? 'অ্যাকাউন্ট তৈরি সফল হয়েছে!' : 'Account created successfully!',
      });
      router.replace(`/${locale}`);
    } catch {
      setErrorMsg(isBangla ? 'সার্ভারে সংযোগ করা যায়নি।' : 'Unable to reach registration server.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-app-bg">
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
          <h1 className="text-2xl font-bold text-green-800 dark:text-lime-400">
            {isBangla ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create Pranora Account'}
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            {isBangla
              ? 'প্রাণোরার সকল সেবা ব্যবহার করতে নিবন্ধন করুন'
              : 'Register to access verified vets, rescue, and pet services'}
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-app-card shadow-2 rounded-xl border border-stroke-subtle">
          {errorMsg && (
            <div className="p-3 mb-4 text-sm text-red-700 bg-red-50 dark:bg-red-900/30 dark:text-red-200 rounded-lg border border-red-200 dark:border-red-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                {isBangla ? 'পূর্ণ নাম' : 'Full Name'}
              </label>
              <Input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={isBangla ? 'আপনার নাম' : 'Your full name'}
                required
              />
            </div>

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
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                {isBangla ? 'মোবাইল নম্বর (ঐচ্ছিক)' : 'Mobile Number (Optional)'}
              </label>
              <Input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01712345678"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                {isBangla ? 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর ও সংখ্যা)' : 'Password (min 8 chars + number)'}
              </label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                {isBangla ? 'পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm Password'}
              </label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            <Button type="submit" variant="primary" size="lg" disabled={isLoading} className="w-full">
              {isLoading
                ? isBangla
                  ? 'তৈরি হচ্ছে...'
                  : 'Creating account...'
                : isBangla
                ? 'রেজিস্ট্রেশন সম্পন্ন করুন'
                : 'Create Account'}
            </Button>
          </form>

          <div className="mt-5 pt-4 border-t border-stroke-subtle text-center text-xs text-content-secondary">
            {isBangla ? 'ইতোমধ্যে অ্যাকাউন্ট আছে?' : 'Already have an account?'}{' '}
            <Link
              href={`/${locale}/login`}
              className="font-semibold text-green-700 dark:text-lime-400 hover:underline"
            >
              {isBangla ? 'লগইন করুন' : 'Sign In'}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
