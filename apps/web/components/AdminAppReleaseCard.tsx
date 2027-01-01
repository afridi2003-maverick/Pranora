'use client';

import React, { useEffect, useState } from 'react';
import { formatDate, useLocale } from '@pranora/i18n';
import { Button, Card, Input, Switch, Textarea } from '@pranora/ui';
import {
  APP_STORES,
  appReleaseConfigSchema,
  CURRENT_APK,
  loadAppReleaseConfig,
  updateAppReleaseConfig,
  type AppReleaseConfig,
  type AppStore,
} from '@pranora/api';
import { useSession } from '../hooks/useSession';
import type { LiveStatus } from '../hooks/useLiveData';
import { LoadGate } from './LoadGate';
import { useToast } from './ToastProvider';

const NAMES = { android: 'showAndroid', ios: 'showIos', apk: 'showApk' } as const;
const EXAMPLES = {
  android: 'https://play.google.com/store/apps/details?id=bd.com.pranora',
  ios: 'https://apps.apple.com/app/pranora/id000000000',
  apk: 'https://pranora.com.bd/releases/pranora-v1.0.0.apk',
} as const;

/** Which downloads the landing page shows, and where they lead. */
export function AdminAppReleaseCard() {
  const { t, locale } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();
  const text = (key: string, values?: Record<string, string>) =>
    t(`dash-admin:super.release.${key}`, values);

  const [values, setValues] = useState<AppReleaseConfig | null>(null);
  const [linkErrors, setLinkErrors] = useState<Record<string, string>>({});
  const [loadStatus, setLoadStatus] = useState<LiveStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadStatus('loading');
    loadAppReleaseConfig(isLive ? supabase : null)
      .then((config) => {
        if (!active) return;
        setValues(config);
        setLoadStatus('ready');
      })
      .catch((err) => {
        console.error('Loading app release failed', err);
        if (active) setLoadStatus('error');
      });
    return () => {
      active = false;
    };
  }, [isLive, supabase, attempt]);

  const set = (change: Partial<AppReleaseConfig>) =>
    setValues((current) => current && { ...current, ...change });
  const setStore = (store: AppStore, change: Partial<AppReleaseConfig>) => {
    set(change);
    setLinkErrors((current) => ({ ...current, [`${store}_url`]: '' }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!values) return;
    setFailed(false);
    const checked = appReleaseConfigSchema.safeParse({
      ...values,
      version_label: values.version_label.trim() || 'v1.0.0',
      android_url: values.android_url?.trim() || null,
      ios_url: values.ios_url?.trim() || null,
      apk_url: values.apk_url?.trim() || null,
    });
    setLinkErrors(
      checked.success
        ? {}
        : Object.fromEntries(
            checked.error.issues.map((issue) => [
              String(issue.path[0]),
              text(issue.message === 'needs_link' ? 'needsLink' : 'badLink'),
            ])
          )
    );
    if (!checked.success) return;

    setSaving(true);
    try {
      await updateAppReleaseConfig(isLive ? supabase : null, checked.data);
      showToast({ type: 'success', message: text('saved') });
    } catch (err) {
      console.error('Saving app release failed', err);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-4 sm:p-6 border border-stroke-subtle bg-app-card">
      <LoadGate state={{ status: loadStatus, reload: () => setAttempt((n) => n + 1) }}>
        {values && (
          <form onSubmit={handleSave} noValidate className="space-y-6">
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-content-primary">{text('links')}</h2>
              {APP_STORES.map((store) => {
                const on = values[`${store}_on`];
                const url = values[`${store}_url`] ?? '';
                return (
                  <div
                    key={store}
                    className="grid gap-3 rounded-2xl border border-stroke-subtle p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-start md:gap-6"
                  >
                    <Switch
                      checked={on}
                      onChange={(next) => setStore(store, { [`${store}_on`]: next })}
                      label={text(NAMES[store])}
                      description={text(on ? 'on' : 'off')}
                    />
                    <Input
                      label={text(store)}
                      type="url"
                      value={url}
                      onChange={(e) => setStore(store, { [`${store}_url`]: e.target.value })}
                      placeholder={EXAMPLES[store]}
                      error={linkErrors[`${store}_url`] || undefined}
                      helperText={
                        url.trim() === CURRENT_APK.url
                          ? text('apkUntil', { date: formatDate(CURRENT_APK.until, locale) })
                          : undefined
                      }
                    />
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label={text('version')}
                value={values.version_label}
                maxLength={40}
                onChange={(e) => set({ version_label: e.target.value })}
                placeholder="v1.0.0"
              />
            </div>

            <div className="space-y-4">
              <p className="text-sm text-content-secondary">{text('noteHelp')}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Textarea
                  rows={3}
                  maxLength={300}
                  label={text('noteBn')}
                  value={values.release_note_bn}
                  onChange={(e) => set({ release_note_bn: e.target.value })}
                />
                <Textarea
                  rows={3}
                  maxLength={300}
                  label={text('noteEn')}
                  value={values.release_note_en}
                  onChange={(e) => set({ release_note_en: e.target.value })}
                />
              </div>
            </div>

            {failed && (
              <p
                role="alert"
                className="p-3 rounded-lg border border-danger-line bg-danger-soft text-sm text-danger"
              >
                {t('common:load.actionFailed')}
              </p>
            )}
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="md" disabled={saving}>
                {text('save')}
              </Button>
            </div>
          </form>
        )}
      </LoadGate>
    </Card>
  );
}
