'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Sparkles } from '@pranora/ui';

/** The chat itself, and pages where the button would cover controls or distract from something urgent. */
const HIDDEN_ON = /^\/(assistant|map|emergency|calls|checkout|onboarding|verify-email|auth)(\/|$)/;

/** The space a page needs at its end so that the button never covers its last controls. */
export function chatButtonSpace(path: string): string {
  if (HIDDEN_ON.test(path)) return 'pb-24 md:pb-8';
  return path === '/shop' ? 'pb-48' : 'pb-44 md:pb-24';
}

/** Opens the AI chat from any page. Visitors sign in first and then land in the chat. */
export function ChatButton({ path }: { path: string }) {
  const { t, locale } = useLocale();
  if (HIDDEN_ON.test(path)) return null;

  // The shop has its cart button in the same corner
  const place = path === '/shop' ? 'bottom-28' : 'bottom-24 md:bottom-6';

  return (
    <Link
      href={`/${locale}/assistant`}
      aria-label={t('ai:openChat')}
      className={`fixed right-4 z-30 inline-flex min-h-[56px] items-center gap-2 rounded-full border border-white/20 bg-green-600 px-4 text-base font-semibold text-white shadow-lg transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg print:hidden md:right-6 md:px-5 ${place}`}
    >
      <Sparkles className="h-5 w-5" aria-hidden="true" />
      <span className="md:hidden">AI</span>
      <span className="hidden md:inline">{t('ai:openChat')}</span>
    </Link>
  );
}
