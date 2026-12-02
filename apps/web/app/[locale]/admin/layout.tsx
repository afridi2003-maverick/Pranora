'use client';

import React from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import { Card, Button } from '@pranora/ui';
import { useSession } from '../../../hooks/useSession';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { locale, isBangla } = useLocale();
  const { isLoading, isAuthenticated, roles, isConfigured } = useSession();

  const isAdmin = roles.some(
    (r) => r.role === 'admin' && r.status === 'verified'
  );

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex justify-center">
        <div className="animate-pulse text-sm font-medium text-content-secondary">
          {isBangla ? 'অ্যাক্সেস যাচাই করা হচ্ছে...' : 'Verifying admin access...'}
        </div>
      </div>
    );
  }

  if (isConfigured && (!isAuthenticated || !isAdmin)) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <Card className="p-6 text-center space-y-4 border border-stroke-subtle bg-app-card">
          <div className="text-3xl">🛡️</div>
          <h1 className="text-xl font-bold text-content-primary">
            {isBangla ? 'অ্যাডমিন অনুমতি প্রয়োজন' : 'Admin Access Required'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'এই পৃষ্ঠাটি শুধুমাত্র অনুমোদিত প্রাণোরা অ্যাডমিনদের জন্য সংরক্ষিত।'
              : 'This area is restricted to verified Pranora administrators.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            {!isAuthenticated && (
              <Link href={`/${locale}/login`}>
                <Button variant="primary" size="sm">
                  {isBangla ? 'লগইন করুন' : 'Sign In'}
                </Button>
              </Link>
            )}
            <Link href={`/${locale}`}>
              <Button variant="secondary" size="sm">
                {isBangla ? 'হোমে ফিরুন' : 'Back to Home'}
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <>
      {!isConfigured && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 px-4 py-1.5 text-center text-xs font-medium text-amber-800 dark:text-amber-200">
          {isBangla
            ? 'ডেমো অ্যাডমিন মোড: লাইভ ডেটাবেস সংযুক্ত হলে শুধুমাত্র যাচাইকৃত অ্যাডমিনরা প্রবেশ করতে পারবেন।'
            : 'Demo Admin Preview: Role-based access control enforces verified admin login when Supabase is configured.'}
        </div>
      )}
      {children}
    </>
  );
}
