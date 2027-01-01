'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@pranora/i18n';
import {
  appDownloads,
  getAppReleaseConfig,
  writtenNote,
  type AppReleaseConfig,
} from '@pranora/api';
import { ArrowUpRight, CheckCircle2, Download, Smartphone } from '@pranora/ui';
import { useInstallApp } from '../hooks/useInstallApp';
import { useSession } from '../hooks/useSession';

const BUTTON =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-6 text-base font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus focus-visible:ring-offset-2 focus-visible:ring-offset-app-card';
const MAIN_BUTTON = `${BUTTON} bg-btn-primary text-btn-primary-text hover:opacity-90`;
const SECOND_BUTTON = `${BUTTON} border border-stroke-medium text-content-primary hover:bg-app-elevated`;

interface AppDownloadBannerProps {
  /** On a page that already has its own h1 */
  isSection?: boolean;
}

/**
 * The downloads a super admin switched on. With all of them off, the landing page has no such card.
 * On a phone without a download, the website itself can be put on the home screen.
 */
export function AppDownloadBanner({ isSection = false }: AppDownloadBannerProps) {
  const Heading = isSection ? 'h2' : 'h1';
  const { t, locale, isBangla } = useLocale();
  const { supabase, isConfigured, roles } = useSession();
  const { device, isInstalled, canAsk, install } = useInstallApp();
  const [config, setConfig] = useState<AppReleaseConfig | null>(null);
  const [showSteps, setShowSteps] = useState(false);

  const isSuperAdmin = roles.some((r) => r.role === 'superadmin' && r.status === 'verified');

  useEffect(() => {
    let active = true;
    getAppReleaseConfig(isConfigured ? supabase : null)
      .then((res) => {
        if (active) setConfig(res);
      })
      .catch((err) => console.error('Could not load app release info', err));
    return () => {
      active = false;
    };
  }, [isConfigured, supabase]);

  const open = config && appDownloads(config);
  // An iPhone cannot open an APK
  const apkUrl = device === 'ios' ? null : open?.apk;
  const downloads = [
    { url: open?.android, label: t('common:getApp.googlePlay') },
    { url: open?.ios, label: t('common:getApp.appStore') },
    { url: apkUrl, label: t('common:getApp.apk') },
  ].filter((d) => d.url);
  const hasDownloads = downloads.length > 0;
  // The super admin's own words come first; until then, what fits this device
  const note =
    (config && writtenNote(config, isBangla ? 'release_note_bn' : 'release_note_en')) ??
    t(apkUrl ? 'common:getApp.apkText' : 'common:getApp.text');
  // Only on phones. Next to a real app, a button that only adds the website to the home screen misleads
  const offersWebsite =
    device === 'ios' || (device === 'android' && !apkUrl && !open?.android);

  if (isSection && open && !open.android && !open.ios && !open.apk) return null;

  return (
    <section
      aria-labelledby="get-app-title"
      className={`mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 ${isSection ? 'pb-16 lg:pb-[120px]' : 'pt-6'}`}
    >
      <div className="grid gap-6 rounded-3xl border border-stroke-subtle bg-app-card p-6 sm:p-8 lg:grid-cols-[1fr_minmax(320px,420px)] lg:items-center lg:gap-10 lg:p-10">
        <div className="flex items-start gap-4">
          <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-app-tinted text-accent sm:flex">
            <Smartphone className="h-7 w-7" aria-hidden="true" />
          </span>
          <div>
            <Heading id="get-app-title" className="text-2xl font-bold text-content-primary sm:text-3xl">
              {t('common:getApp.title')}
            </Heading>
            <p className="mt-2 text-base text-content-secondary">
              {config && hasDownloads ? `${config.version_label} · ${note}` : note}
            </p>
            {isSuperAdmin && (
              <Link
                href={`/${locale}/superadmin/app-release`}
                className="mt-1 inline-flex min-h-[48px] items-center gap-1 text-sm font-semibold text-accent hover:underline"
              >
                {t('common:getApp.manage')}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {downloads.map(({ url, label }, i) => (
            <a
              key={label}
              href={url ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className={`${i === 0 ? MAIN_BUTTON : SECOND_BUTTON} w-full`}
            >
              <Download className="h-5 w-5" aria-hidden="true" />
              {label}
            </a>
          ))}
          {apkUrl && (
            <p className="text-sm text-content-secondary">{t('common:getApp.apkHelp')}</p>
          )}

          {device === 'computer' && config && !hasDownloads && (
            <p className="text-base text-content-secondary">{t('common:getApp.openOnPhone')}</p>
          )}

          {!offersWebsite ? null : isInstalled ? (
            <p className="flex items-center gap-2 text-base font-medium text-accent" role="status">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              {t('common:getApp.installed')}
            </p>
          ) : (
            <>
              <button
                type="button"
                onClick={() => (canAsk ? void install() : setShowSteps((open) => !open))}
                aria-expanded={canAsk ? undefined : showSteps}
                aria-controls={canAsk ? undefined : 'get-app-steps'}
                className={`${hasDownloads ? SECOND_BUTTON : MAIN_BUTTON} w-full`}
              >
                <Smartphone className="h-5 w-5" aria-hidden="true" />
                {t('common:getApp.install')}
              </button>
              {showSteps && !canAsk && (
                <ol
                  id="get-app-steps"
                  className="list-decimal space-y-2 rounded-2xl bg-app-elevated py-4 pl-9 pr-4 text-base text-content-primary"
                >
                  {[1, 2, 3].map((step) => (
                    <li key={step}>{t(`common:getApp.${device}${step}`)}</li>
                  ))}
                </ol>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
