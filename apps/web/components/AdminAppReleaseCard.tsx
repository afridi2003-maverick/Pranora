'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input, Textarea } from '@pranora/ui';
import {
  DEFAULT_APP_RELEASE_CONFIG,
  loadAppReleaseConfig,
  updateAppReleaseConfig,
  type AppReleaseStatus,
} from '@pranora/api';
import { useSession } from '../hooks/useSession';
import type { LiveStatus } from '../hooks/useLiveData';
import { LoadGate } from './LoadGate';
import { useToast } from './ToastProvider';

export function AdminAppReleaseCard() {
  const { t, isBangla } = useLocale();
  const { supabase, isLive } = useSession();
  const { showToast } = useToast();

  const [status, setStatus] = useState<AppReleaseStatus>('in_progress');
  const [versionLabel, setVersionLabel] = useState(DEFAULT_APP_RELEASE_CONFIG.version_label);
  const [androidUrl, setAndroidUrl] = useState('');
  const [iosUrl, setIosUrl] = useState('');
  const [apkUrl, setApkUrl] = useState('');
  const [releaseNoteEn, setReleaseNoteEn] = useState(DEFAULT_APP_RELEASE_CONFIG.release_note_en);
  const [releaseNoteBn, setReleaseNoteBn] = useState(DEFAULT_APP_RELEASE_CONFIG.release_note_bn);
  const [loadStatus, setLoadStatus] = useState<LiveStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoadStatus('loading');
    const client = isLive ? supabase : null;
    loadAppReleaseConfig(client)
      .then((cfg) => {
        if (!active) return;
        setStatus(cfg.status);
        setVersionLabel(cfg.version_label);
        setAndroidUrl(cfg.android_url ?? '');
        setIosUrl(cfg.ios_url ?? '');
        setApkUrl(cfg.apk_url ?? '');
        setReleaseNoteEn(cfg.release_note_en);
        setReleaseNoteBn(cfg.release_note_bn);
        setLoadStatus('ready');
      })
      .catch((err) => {
        console.error('Could not load app release info', err);
        if (active) setLoadStatus('error');
      });
    return () => {
      active = false;
    };
  }, [isLive, supabase, attempt]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (status === 'public' && !androidUrl.trim() && !iosUrl.trim() && !apkUrl.trim()) {
      setErrorMsg(
        isBangla
          ? 'পাবলিক করার আগে অন্তত একটি ডাউনলোড লিংক (Play Store, App Store বা APK) দিন।'
          : 'Provide at least one download URL (Google Play, App Store, or APK) before publishing.'
      );
      return;
    }

    setSaving(true);
    try {
      const client = isLive ? supabase : null;
      await updateAppReleaseConfig(client, {
        status,
        version_label: versionLabel.trim() || 'v1.0.0',
        android_url: androidUrl.trim() || null,
        ios_url: iosUrl.trim() || null,
        apk_url: apkUrl.trim() || null,
        release_note_en: releaseNoteEn.trim(),
        release_note_bn: releaseNoteBn.trim(),
      });
      showToast({
        type: 'success',
        message: isBangla
          ? 'অ্যাপ রিলিজ সেটিংস সংরক্ষিত হয়েছে!'
          : 'App release configuration updated!',
      });
    } catch (err) {
      console.error('Saving app release failed', err);
      setErrorMsg(t('common:load.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-6 space-y-5 border border-stroke-subtle bg-app-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-content-primary">
            {isBangla ? 'মোবাইল অ্যাপ ডাউনলোড ব্যানার কন্ট্রোল' : 'Mobile App Release & Banner Control'}
          </h2>
          <p className="text-xs text-content-secondary mt-0.5">
            {isBangla
              ? 'ফুটারের উপরের অ্যাপ ডাউনলোড ব্যানারের অবস্থা ("নির্মাণাধীন" বা "পাবলিক") এবং স্টোর লিংক নিয়ন্ত্রণ করুন।'
              : 'Toggle the App Download Banner above the Footer between In Progress and Public, and manage store links.'}
          </p>
        </div>

        {loadStatus === 'ready' && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              status === 'public'
                ? 'bg-app-tinted text-accent'
                : 'bg-warning-soft text-warning'
            }`}
          >
            {status === 'public'
              ? isBangla
                ? 'পাবলিক (লাইভ)'
                : 'Public (Live)'
              : isBangla
                ? 'নির্মাণাধীন'
                : 'On Process (In Progress)'}
          </span>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-danger-line bg-danger-soft text-sm text-danger"
        >
          {errorMsg}
        </div>
      )}

      <LoadGate state={{ status: loadStatus, reload: () => setAttempt((n) => n + 1) }}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-content-primary">
              {isBangla ? 'রিলিজ স্ট্যাটাস' : 'Release Status'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={status === 'in_progress' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setStatus('in_progress')}
              >
                {isBangla ? 'নির্মাণাধীন' : 'On Process (In Progress)'}
              </Button>
              <Button
                type="button"
                variant={status === 'public' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setStatus('public')}
              >
                {isBangla ? 'পাবলিক' : 'Public (Live Download)'}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label={isBangla ? 'ভার্সন লেবেল' : 'Version Label'}
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="v1.0.0"
              required
            />
            <Input
              label="Google Play URL (Android)"
              type="url"
              value={androidUrl}
              onChange={(e) => setAndroidUrl(e.target.value)}
              placeholder="https://play.google.com/store/apps/details?id=bd.com.pranora"
            />
            <Input
              label="App Store URL (iOS)"
              type="url"
              value={iosUrl}
              onChange={(e) => setIosUrl(e.target.value)}
              placeholder="https://apps.apple.com/app/pranora/id000000000"
            />
            <Input
              label={isBangla ? 'ডাইরেক্ট APK লিংক (ঐচ্ছিক)' : 'Direct APK URL (Optional)'}
              type="url"
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              placeholder="https://pranora.com.bd/releases/pranora-v1.0.0.apk"
            />
          </div>

          <p className="text-sm text-content-secondary">{t('dash-admin:super.release.noteHelp')}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Textarea
              rows={3}
              maxLength={300}
              label={isBangla ? 'রিলিজ নোট (ইংরেজি)' : 'Release Note (English)'}
              value={releaseNoteEn}
              onChange={(e) => setReleaseNoteEn(e.target.value)}
            />
            <Textarea
              rows={3}
              maxLength={300}
              label={isBangla ? 'রিলিজ নোট (বাংলা)' : 'Release Note (Bangla)'}
              value={releaseNoteBn}
              onChange={(e) => setReleaseNoteBn(e.target.value)}
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" size="md" disabled={saving}>
              {saving
                ? isBangla
                  ? 'সংরক্ষণ হচ্ছে...'
                  : 'Saving...'
                : isBangla
                  ? 'রিলিজ সেটিংস সেভ করুন'
                  : 'Save Release Settings'}
            </Button>
          </div>
        </form>
      </LoadGate>
    </Card>
  );
}
