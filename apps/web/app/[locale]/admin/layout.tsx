'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale } from '@pranora/i18n';
import { Card, Button } from '@pranora/ui';
import { useSession } from '../../../hooks/useSession';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { locale, isBangla } = useLocale();
  const pathname = usePathname() || '';
  const { isLoading, isAuthenticated, isAdmin, user } = useSession();

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex justify-center">
        <div className="animate-pulse text-sm font-medium text-content-secondary">
          {isBangla ? 'অ্যাডমিন অনুমতি যাচাই হচ্ছে...' : 'Verifying administrator permissions...'}
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <Card className="p-6 text-center space-y-4 border border-stroke-subtle bg-app-card">
          <div className="text-3xl">🔐</div>
          <h1 className="text-xl font-bold text-content-primary">
            {isBangla ? 'লগইন প্রয়োজন (401)' : 'Authentication Required (401)'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'অ্যাডমিন প্যানেলে প্রবেশ করতে আগে আপনার অ্যাকাউন্টে লগইন করুন।'
              : 'Please sign in to verify your role before opening the Admin Panel.'}
          </p>
          <div className="flex justify-center pt-2">
            <Link href={`/${locale}/login`}>
              <Button variant="primary" size="sm">
                {isBangla ? 'লগইন করুন' : 'Sign In'}
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <Card className="p-6 text-center space-y-4 border border-red-200 dark:border-red-900/50 bg-app-card">
          <div className="text-3xl">⛔</div>
          <h1 className="text-xl font-bold text-red-600 dark:text-red-400">
            {isBangla ? '৪০৩ — অ্যাক্সেস অনুমোদিত নয়' : '403 — Access Denied'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'এই অ্যাডমিন প্যানেলটি শুধুমাত্র যাচাইকৃত প্রাণোরা অ্যাডমিনদের জন্য। আপনার অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই।'
              : 'This Admin Panel is restricted strictly to administrators. Your account does not hold the admin role.'}
          </p>
          <p className="text-xs font-mono text-content-secondary">
            Signed in as: {user?.email || user?.phone || user?.id} ({user?.role || 'user'})
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link href={`/${locale}`}>
              <Button variant="primary" size="sm">
                {isBangla ? 'হোমে ফিরুন' : 'Back to Home'}
              </Button>
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  const navItems = [
    { href: `/${locale}/admin`, exact: true, icon: '📊', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard' },
    { href: `/${locale}/admin/users`, icon: '👥', labelBn: 'ব্যবহারকারী', labelEn: 'Users' },
    { href: `/${locale}/admin/content`, icon: '🗂️', labelBn: 'কনটেন্ট', labelEn: 'Content' },
    { href: `/${locale}/admin/verifications`, icon: '✅', labelBn: 'ভেরিফিকেশন', labelEn: 'Verifications' },
    { href: `/${locale}/admin/moderation`, icon: '🚩', labelBn: 'মডারেশন', labelEn: 'Reports' },
    { href: `/${locale}/admin/rescue-queue`, icon: '🚨', labelBn: 'উদ্ধার কিউ', labelEn: 'Rescue Queue' },
    { href: `/${locale}/admin/announcements`, icon: '📢', labelBn: 'ঘোষণা', labelEn: 'Announcements' },
    { href: `/${locale}/admin/payouts`, icon: '💳', labelBn: 'পে-আউট', labelEn: 'Payouts' },
    { href: `/${locale}/admin/refunds`, icon: '💰', labelBn: 'রিফান্ড', labelEn: 'Refunds' },
    { href: `/${locale}/admin/settings`, icon: '⚙️', labelBn: 'সেটিংস', labelEn: 'Settings' },
    { href: `/${locale}/admin/audit`, icon: '📝', labelBn: 'অডিট লগ', labelEn: 'Audit Logs' },
  ];

  return (
    <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-5 flex flex-col lg:flex-row gap-6">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0">
        <Card className="p-3 bg-app-card border border-stroke-subtle sticky top-20 space-y-1">
          <div className="px-3 py-2 border-b border-stroke-subtle mb-2">
            <div className="text-xs font-bold uppercase tracking-wider text-green-700 dark:text-lime-400">
              🛡️ {isBangla ? 'অ্যাডমিন প্যানেল' : 'Admin Console'}
            </div>
            <div className="text-[11px] text-content-secondary truncate mt-0.5">
              {user?.email || user?.fullName}
            </div>
          </div>

          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-btn-primary text-btn-primary-text font-semibold'
                    : 'text-content-primary hover:bg-app-elevated'
                }`}
              >
                <span>{item.icon}</span>
                <span>{isBangla ? item.labelBn : item.labelEn}</span>
              </Link>
            );
          })}
        </Card>
      </aside>

      {/* Mobile / Tablet Horizontal Tabs */}
      <div className="lg:hidden overflow-x-auto pb-1">
        <div className="flex gap-1.5 min-w-max">
          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-btn-primary text-btn-primary-text border-transparent'
                    : 'bg-app-card border-stroke-subtle text-content-primary'
                }`}
              >
                {item.icon} {isBangla ? item.labelBn : item.labelEn}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
