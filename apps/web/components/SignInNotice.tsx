'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { loginHref } from '../lib/auth-redirect';

/** Tells a signed-out visitor why they need an account and brings them back afterwards. */
export function SignInNotice({ message, className = '' }: { message?: string; className?: string }) {
  const { t, locale } = useLocale();
  const [next, setNext] = useState<string>();

  useEffect(() => {
    setNext(window.location.pathname + window.location.search);
  }, []);

  return (
    <div
      role="status"
      className={`p-4 rounded-xl border border-stroke-medium bg-app-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <p className="text-sm text-content-primary">{message ?? t('common:signInNotice.message')}</p>
      <Link
        href={loginHref(locale, next)}
        className="shrink-0 inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-green-600 text-white text-sm font-semibold hover:opacity-90"
      >
        {t('common:signInNotice.action')}
      </Link>
    </div>
  );
}
