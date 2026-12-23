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
  const { isLoading, isAuthenticated, isAdmin } = useSession();

  const navItems = [
    { href: `/${locale}/admin`, labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', exact: true },
    { href: `/${locale}/admin/users`, labelBn: 'ব্যবহারকারী', labelEn: 'Users' },
    { href: `/${locale}/admin/content`, labelBn: 'কন্টেন্ট', labelEn: 'Content' },
    { href: `/${locale}/admin/moderation`, labelBn: 'মডারেশন', labelEn: 'Moderation' },
    { href: `/${locale}/admin/verifications`, labelBn: 'যাচাইকরণ', labelEn: 'Verifications' },
    { href: `/${locale}/admin/rescue-queue`, labelBn: 'উদ্ধার কিউ', labelEn: 'Rescue Queue' },
    { href: `/${locale}/admin/payouts`, labelBn: 'পেআউট', labelEn: 'Payouts' },
    { href: `/${locale}/admin/refunds`, labelBn: 'রিফান্ড', labelEn: 'Refunds' },
    { href: `/${locale}/admin/announcements`, labelBn: 'ঘোষণা', labelEn: 'Announcements' },
    { href: `/${locale}/admin/settings`, labelBn: 'সেটিংস', labelEn: 'Settings' },
    { href: `/${locale}/admin/audit`, labelBn: 'অডিট লগ', labelEn: 'Audit Log' },
  ];

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 flex justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 rounded-full border-2 border-accent border-t-transparent animate-spin" />
          <div className="text-sm font-medium text-content-secondary">
            {isBangla ? 'অ্যাডমিন অ্যাক্সেস যাচাই করা হচ্ছে...' : 'Verifying admin access...'}
          </div>
        </div>
      </div>
    );
  }

  // Strict RBAC: always deny non-admin users with 403 UI
  if (!isAuthenticated || !isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <Card className="p-8 text-center space-y-4 border border-danger-line bg-app-card">
          <div className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-danger-soft text-danger text-xs font-bold">
            {isAuthenticated ? '403 · Forbidden' : '401 · Unauthorized'}
          </div>
          <h1 className="text-xl font-bold text-content-primary">
            {isAuthenticated
              ? isBangla
                ? 'অ্যাক্সেস প্রত্যাখ্যাত (Access Denied)'
                : 'Access Denied'
              : isBangla
                ? 'লগইন প্রয়োজন'
                : 'Authentication Required'}
          </h1>
          <p className="text-sm text-content-secondary">
            {isBangla
              ? 'এই অ্যাডমিন প্যানেলটি শুধুমাত্র যাচাইকৃত প্রাণোরা অ্যাডমিনদের জন্য সংরক্ষিত।'
              : 'This Admin Panel is restricted to verified Pranora administrators only.'}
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
    <div className="max-w-[1380px] mx-auto px-4 py-6 flex flex-col lg:flex-row gap-6">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-56 shrink-0">
        <div className="sticky top-20 rounded-[16px] border border-stroke-subtle bg-app-card p-3 space-y-1">
          <div className="px-3 py-2 mb-1 border-b border-stroke-subtle">
            <p className="text-xs font-bold uppercase tracking-wider text-accent">
              {isBangla ? 'অ্যাডমিন প্যানেল' : 'Admin Panel'}
            </p>
          </div>
          {navItems.map((item) => {
            const active = item.exact
              ? pathname === item.href || pathname === `${item.href}/`
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-btn-primary text-btn-primary-text font-semibold'
                    : 'text-content-secondary hover:text-content-primary hover:bg-app-elevated'
                }`}
              >
                {isBangla ? item.labelBn : item.labelEn}
              </Link>
            );
          })}
        </div>
      </aside>

      {/* Mobile Horizontal Nav */}
      <nav className="lg:hidden flex gap-2 overflow-x-auto pb-2" aria-label="Admin navigation">
        {navItems.map((item) => {
          const active = item.exact
            ? pathname === item.href || pathname === `${item.href}/`
            : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-btn-primary text-btn-primary-text border-transparent'
                  : 'bg-app-card border-stroke-subtle text-content-secondary'
              }`}
            >
              {isBangla ? item.labelBn : item.labelEn}
            </Link>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
