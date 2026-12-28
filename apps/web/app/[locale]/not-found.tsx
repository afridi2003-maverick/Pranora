'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Button, Card, PawPrint } from '@pranora/ui';

export default function LocaleNotFound() {
  const { locale, isBangla } = useLocale();

  return (
    <main className="max-w-lg mx-auto px-4 py-20">
      <Card className="p-8 text-center space-y-4 border border-stroke-subtle bg-app-card">
        <div className="text-4xl"><PawPrint className="inline-block h-[1em] w-[1em] align-[-0.125em]" aria-hidden="true" /></div>
        <h1 className="text-2xl font-bold text-content-primary">
          {isBangla ? 'পৃষ্ঠাটি পাওয়া যায়নি (৪০৪)' : 'Page Not Found (404)'}
        </h1>
        <p className="text-sm text-content-secondary leading-relaxed">
          {isBangla
            ? 'আপনি যে পৃষ্ঠাটি খুঁজছেন তা সরানো হয়েছে বা বর্তমানে উপলব্ধ নয়।'
            : 'The page you are looking for does not exist or has been moved.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link href={`/${locale}`}>
            <Button variant="primary" size="sm">
              {isBangla ? 'হোমে ফিরুন' : 'Back to Home'}
            </Button>
          </Link>
          <Link href={`/${locale}/services`}>
            <Button variant="secondary" size="sm">
              {isBangla ? 'সেবাসমূহ দেখুন' : 'Explore Services'}
            </Button>
          </Link>
        </div>
      </Card>
    </main>
  );
}
