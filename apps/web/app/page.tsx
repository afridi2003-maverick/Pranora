import React from 'react';
import { cookies } from 'next/headers';
import { LocaleProvider, isValidLocale, DEFAULT_LOCALE } from '@pranora/i18n';
import { AppIntro } from '../components/AppIntro';
import { AppShell } from '../components/AppShell';
import { HomeDashboard } from '../components/HomeDashboard';

export default async function HomePage() {
  // Read the saved language on the server, so the first render matches the browser
  const saved = (await cookies()).get('NEXT_LOCALE')?.value;
  const locale = saved && isValidLocale(saved) ? saved : DEFAULT_LOCALE;

  return (
    <LocaleProvider initialLocale={locale}>
      <AppIntro />
      <AppShell>
        <HomeDashboard />
      </AppShell>
    </LocaleProvider>
  );
}
