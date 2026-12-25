'use client';

import React from 'react';
import Link from 'next/link';
import { FIRST_AID, useLocale } from '@pranora/i18n';
import { Lock, Siren } from '@pranora/ui';
import { loginHref, signupHref } from '../lib/auth-redirect';
import { useSession } from '../hooks/useSession';
import { BiText } from './BiText';

/** Sign up and log in buttons that return to the chosen service afterwards. */
export function JoinButtons({ next }: { next?: string }) {
  const { locale } = useLocale();
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Link
        href={signupHref(locale, next)}
        className="inline-flex min-h-[44px] items-center px-5 rounded-full bg-btn-primary text-btn-primary-text text-sm font-semibold hover:opacity-90 transition-opacity"
      >
        <BiText bn="সাইন আপ করুন" en="Sign Up" />
      </Link>
      <Link
        href={loginHref(locale, next)}
        className="inline-flex min-h-[44px] items-center px-5 rounded-full border border-stroke-medium bg-app-elevated text-content-primary text-sm font-semibold hover:bg-app-card transition-colors"
      >
        <BiText bn="লগইন করুন" en="Sign In" />
      </Link>
    </div>
  );
}

export function LockedNote() {
  return (
    <p className="inline-flex items-start gap-2 text-sm text-content-secondary">
      <Lock className="w-4 h-4 mt-0.5 shrink-0 text-accent" aria-hidden="true" />
      <BiText
        block
        bn="সেবার তথ্য সবাই দেখতে পারেন। সেবা নিতে সাইন আপ বা লগইন করুন।"
        en="Anyone can read about our services. Sign up or sign in to use them."
      />
    </p>
  );
}

/** First aid for everyone; the clinic map and hotline page need an account. */
export function EmergencyInfo() {
  const { t, locale } = useLocale();
  const { isLoading, isAuthenticated } = useSession();
  return (
    <section
      id="emergency-info"
      aria-labelledby="emergency-info-title"
      className="scroll-mt-28 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8"
    >
      <div className="rounded-[20px] border border-emergency-600/30 bg-app-card p-6 sm:p-8 space-y-5">
        <h2 id="emergency-info-title" className="flex items-center gap-2 text-xl sm:text-2xl font-medium text-content-primary">
          <Siren className="w-5 h-5 shrink-0 text-danger" aria-hidden="true" />
          <BiText block bn="জরুরি অবস্থায় প্রথমে যা করবেন" en="What to do first in an emergency" />
        </h2>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 list-disc pl-5 text-sm text-content-primary leading-relaxed">
          {FIRST_AID.map((tip) => (
            <li key={tip.en}>
              <BiText block bn={tip.bn} en={tip.en} />
            </li>
          ))}
        </ul>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-stroke-subtle pt-5">
          <p className="text-sm text-content-secondary">
            {t(isAuthenticated ? 'common:emergencyInfo.member' : 'common:emergencyInfo.visitor')}
          </p>
          <div className={isLoading ? 'invisible' : undefined}>
            {isAuthenticated ? (
              <Link
                href={`/${locale}/emergency`}
                className="inline-flex min-h-[48px] items-center rounded-full bg-emergency-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-emergency-700"
              >
                {t('common:emergencyInfo.open')}
              </Link>
            ) : (
              <JoinButtons next={`/${locale}/emergency`} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
