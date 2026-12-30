'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Sparkles } from '@pranora/ui';

/** The chat itself, the shop, and pages where the button would cover controls or distract from something urgent. */
const HIDDEN_ON = /^\/(assistant|map|emergency|calls|checkout|onboarding|verify-email|auth)(\/|$)|^\/shop(\/track)?$/;

/** The space a page needs at its end so that the button never covers its last controls. */
export function chatButtonSpace(path: string): string {
  // The shop has its cart button there
  if (path === '/shop') return 'pb-44 md:pb-24';
  return HIDDEN_ON.test(path) ? 'pb-24 md:pb-8' : 'pb-44 md:pb-24';
}

/** Opens the AI chat from any page. Visitors sign in first and then land in the chat. */
export function ChatButton({ path }: { path: string }) {
  const { t, locale } = useLocale();
  if (HIDDEN_ON.test(path)) return null;

  return (
    <Link
      href={`/${locale}/assistant`}
      aria-label={t('ai:openChat')}
      className="fixed bottom-24 right-4 z-30 inline-flex min-h-[56px] items-center gap-2 rounded-full border border-white/20 bg-green-600 px-4 text-base font-semibold text-white shadow-lg transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg print:hidden md:bottom-6 md:right-6 md:px-5"
    >
      <Sparkles className="h-5 w-5" aria-hidden="true" />
      <span className="md:hidden">AI</span>
      <span className="hidden md:inline">{t('ai:openChat')}</span>
    </Link>
  );
}
