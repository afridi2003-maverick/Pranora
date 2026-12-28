'use client';

import React, { useEffect, useState } from 'react';
import { DEFAULT_LOCALE, LocaleProvider, type Locale } from '@pranora/i18n';
import LocaleNotFound from './[locale]/not-found';

/** For addresses that match no page. These open outside the language layout, so it is set here. */
export default function NotFound() {
  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);

  // The page is built once for every address, so the language is only known in the browser
  useEffect(() => {
    if (/^\/en(\/|$)/.test(window.location.pathname)) setLocale('en');
  }, []);

  return (
    <LocaleProvider key={locale} initialLocale={locale}>
      <div lang={locale} className="min-h-screen bg-app-bg text-content-primary">
        <LocaleNotFound />
      </div>
    </LocaleProvider>
  );
}
