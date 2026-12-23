'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import {
  Button,
  Card,
  Input,
  Mail,
  Lock,
  AlertCircle,
} from '@pranora/ui';
import { emailSchema } from '@pranora/validation';
import { useSession, type DemoRole } from '../../../../hooks/useSession';
import { authErrorMessage, authLimitMessage } from '../../../../lib/authErrors';
import { sendConfirmationEmail } from '../../../../lib/confirmEmail';
import { useToast } from '../../../../components/ToastProvider';
import { afterSignInPath, signupHref } from '../../../../lib/auth-redirect';

const DEMOS: DemoRole[] = ['consumer', 'admin', 'superadmin'];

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

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mustConfirm, setMustConfirm] = useState(false);
  const [next, setNext] = useState<string>();

  useEffect(() => {
    setNext(new URLSearchParams(window.location.search).get('next') ?? undefined);
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      router.replace(afterSignInPath(locale));
    }
  }, [isAuthenticated, locale, router]);

  const openDemo = (role: DemoRole) => {
    signInDemo(role);
    showToast({ type: 'success', message: t('dash-core:demo.started') });
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMustConfirm(false);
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
        setMustConfirm(error.code === 'email_not_confirmed');
        setErrorMsg(authErrorMessage(t, error.code ?? 'invalid_credentials'));
        return;
      }
      await refreshSession();
      router.push(afterSignInPath(locale));
    } catch (err) {
      console.error('Sign-in failed', err);
      setErrorMsg(authErrorMessage(t));
    } finally {
      setIsLoading(false);
    }
  };

  const resendLink = async () => {
    setIsLoading(true);
    try {
      const code = await sendConfirmationEmail(supabase, email.trim().toLowerCase(), locale);
      if (code) {
        setErrorMsg(authErrorMessage(t, code));
        return;
      }
      setErrorMsg(null);
      setMustConfirm(false);
      showToast({ type: 'success', message: t('auth:signup.linkSent') });
    } catch {
      setErrorMsg(authErrorMessage(t, 'send_failed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-80px)] flex items-center justify-center p-4 py-8 sm:py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <span className="text-4xl mb-2 inline-block" aria-hidden="true">
            🐾
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-accent">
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
            <div className="p-3 mb-5 rounded-lg border border-warning-line bg-warning-soft text-warning text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isBangla
                  ? 'লোকাল মোড: Supabase কী কনফিগার করা নেই (.env.local)। লগইন করতে Supabase সংযুক্ত করুন।'
                  : 'Local mode: Supabase credentials are using placeholders in .env.local. Configure real keys to sign in.'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 mb-5 text-sm text-danger bg-danger-soft rounded-lg border border-danger-line flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mustConfirm && (
            <Button
              variant="secondary"
              isFullWidth
              disabled={isLoading}
              onClick={resendLink}
              className="mb-5"
            >
              {t('auth:signup.resendLink')}
            </Button>
          )}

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
              className="flex min-h-[48px] items-center justify-center text-sm font-semibold text-accent hover:underline"
            >
              {t('auth:login.forgot')}
            </Link>
          </form>

          {isDemoLoginEnabled && (
            <section
              aria-labelledby="demo-title"
              className="mt-4 space-y-3 border-t border-stroke-subtle pt-5"
            >
              <div>
                <h2 id="demo-title" className="text-lg font-bold text-content-primary">
                  {t('dash-core:demo.title')}
                </h2>
                <p className="text-sm text-content-secondary">{t('dash-core:demo.note')}</p>
              </div>
              {DEMOS.map((role) => (
                <Button key={role} variant="secondary" isFullWidth onClick={() => openDemo(role)}>
                  {t(`dash-core:roles.${role}`)}
                </Button>
              ))}
            </section>
          )}

          <div className="mt-6 pt-4 border-t border-stroke-subtle text-center text-sm text-content-secondary">
            <span>{isBangla ? 'নতুন ব্যবহারকারী?' : "Don't have an account?"} </span>
            <Link
              href={signupHref(locale, next)}
              className="font-semibold text-accent hover:underline"
            >
              {isBangla ? 'সাইন আপ' : 'Sign Up'}
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
