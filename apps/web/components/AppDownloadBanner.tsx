'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import {
  DEFAULT_APP_RELEASE_CONFIG,
  getAppReleaseConfig,
  type AppReleaseConfig,
} from '@pranora/api';
import { ArrowUpRight, Bell, CheckCircle2, Sparkles } from '@pranora/ui';
import { useSession } from '../hooks/useSession';

export function AppDownloadBanner() {
  const { locale, isBangla } = useLocale();
  const { supabase, isConfigured, roles } = useSession();

  const [config, setConfig] = useState<AppReleaseConfig>(DEFAULT_APP_RELEASE_CONFIG);
  const [notifyContact, setNotifyContact] = useState('');
  const [waitlistSaved, setWaitlistSaved] = useState(false);

  const isAdmin = roles.some((r) => r.role === 'admin' && r.status === 'verified');

  useEffect(() => {
    let active = true;
    const client = isConfigured ? supabase : null;
    getAppReleaseConfig(client)
      .then((res) => {
        if (active && res) setConfig(res);
      })
      .catch((err) => console.error('Could not load app release info', err));
    return () => {
      active = false;
    };
  }, [isConfigured, supabase]);

  const handleWaitlistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyContact.trim()) return;
    setWaitlistSaved(true);
    setNotifyContact('');
  };

  const isPublic = config.status === 'public';
  const hasAnyDownloadLink = Boolean(config.android_url || config.ios_url || config.apk_url);

  return (
    <section
      aria-label={isBangla ? 'প্রাণোরা মোবাইল অ্যাপ' : 'Pranora Mobile App'}
      className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6"
    >
      <div className="rounded-[24px] border border-stroke-subtle bg-app-card p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-app-tinted text-accent text-xs font-semibold">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5"
                aria-hidden="true"
              >
                <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
                <path d="M12 18h.01" />
              </svg>
              <span>{isBangla ? 'প্রাণোরা মোবাইল অ্যাপ' : 'Pranora Mobile App'}</span>
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                isPublic
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
              }`}
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>
                {isPublic
                  ? `${isBangla ? 'এখন উপলব্ধ' : 'Available Now'} · ${config.version_label}`
                  : `${isBangla ? 'নির্মাণাধীন / শীঘ্রই আসছে' : 'In Development / Coming Soon'} · ${config.version_label}`}
              </span>
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold text-content-primary tracking-tight">
            {isPublic
              ? isBangla
                ? 'পকেটেই রাখুন খামারি, ভেট ও পোষ্য সেবা'
                : 'Take Pranora Vet, Khamari & Pet Care Everywhere'
              : isBangla
                ? 'প্রাণোরা মোবাইল অ্যাপ আসছে খুব শীঘ্রই'
                : 'Pranora Mobile App — Coming Soon'}
          </h2>

          <p className="text-sm text-content-secondary leading-relaxed">
            {isBangla ? config.release_note_bn : config.release_note_en}
          </p>

          {isAdmin && (
            <div className="pt-1">
              <Link
                href={`/${locale}/admin/app-release`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                <span>
                  {isBangla ? 'অ্যাডমিন: অ্যাপ রিলিজ সেটিংস পরিবর্তন করুন' : 'Admin: Manage App Release Status'}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>

        {/* Right Action Area */}
        <div className="w-full lg:w-auto lg:min-w-[340px] shrink-0">
          {isPublic && hasAnyDownloadLink ? (
            <div className="flex flex-wrap items-center gap-3">
              {config.android_url && (
                <a
                  href={config.android_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-btn-primary text-btn-primary-text text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  <span>{isBangla ? 'Google Play থেকে ডাউনলোড' : 'Get on Google Play'}</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              )}

              {config.ios_url && (
                <a
                  href={config.ios_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-stroke-medium bg-app-elevated text-content-primary text-sm font-semibold hover:bg-app-bg transition-colors"
                >
                  <span>{isBangla ? 'App Store থেকে ডাউনলোড' : 'Download on App Store'}</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              )}

              {config.apk_url && (
                <a
                  href={config.apk_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-full border border-stroke-subtle text-xs font-semibold text-content-secondary hover:text-content-primary hover:border-stroke-medium transition-colors"
                >
                  <span>{isBangla ? 'ডাইরেক্ট APK' : 'Direct APK'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          ) : (
            <div className="rounded-[16px] border border-stroke-subtle bg-app-elevated/60 p-4 space-y-3">
              {waitlistSaved ? (
                <div className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isBangla
                      ? 'ধন্যবাদ! অ্যাপ চালু হলেই আপনাকে জানানো হবে।'
                      : "You're on the list! We'll notify you at launch."}
                  </span>
                </div>
              ) : (
                <form onSubmit={handleWaitlistSubmit} className="space-y-2.5">
                  <label
                    htmlFor="app-waitlist-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-content-primary"
                  >
                    <Bell className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                    <span>
                      {isBangla
                        ? 'রিলিজ হলে নোটিফিকেশন পেতে ফোন বা ইমেইল দিন'
                        : 'Get notified when the app launches'}
                    </span>
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="app-waitlist-input"
                      type="text"
                      value={notifyContact}
                      onChange={(e) => setNotifyContact(e.target.value)}
                      placeholder={isBangla ? '017XXXXXXXX বা email@example.com' : '017XXXXXXXX or email'}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-lg text-sm bg-app-card text-content-primary border border-stroke-subtle focus:outline-none focus:ring-2 focus:ring-green-600"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-btn-primary text-btn-primary-text text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                    >
                      {isBangla ? 'আমাকে জানান' : 'Notify Me'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
