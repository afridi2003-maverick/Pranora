'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { AdminAppReleaseCard } from '../../../../components/AdminAppReleaseCard';

export default function AdminAppReleasePage() {
  const { locale, isBangla } = useLocale();

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">
            {isBangla ? 'অ্যাপ রিলিজ ম্যানেজমেন্ট' : 'App Release Management'}
          </h1>
          <p className="text-sm text-content-secondary mt-1">
            {isBangla
              ? 'প্রাণোরা মোবাইল অ্যাপের পাবলিক ডাউনলোড অবস্থা ও স্টোর লিংক পরিচালনা করুন।'
              : 'Manage public mobile app download availability and store links.'}
          </p>
        </div>

        <Link
          href={`/${locale}/admin/audit`}
          className="text-xs font-semibold text-accent hover:underline"
        >
          {isBangla ? 'অডিট লগ দেখুন →' : 'View Audit Log →'}
        </Link>
      </div>

      <AdminAppReleaseCard />
    </main>
  );
}
