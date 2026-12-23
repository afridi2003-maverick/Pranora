'use client';

import React, { useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Input } from '@pranora/ui';
import { useSession } from '../../../../hooks/useSession';

export default function AdminAnnouncementsPage() {
  const { t, isBangla } = useLocale();
  const { authFetch } = useSession();

  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyBn, setBodyBn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [sending, setSending] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultMsg(null);
    setErrorMsg(null);
    if (!(titleBn.trim() || titleEn.trim()) || !(bodyBn.trim() || bodyEn.trim())) {
      setErrorMsg(t('admin:announce.required'));
      return;
    }
    if (!window.confirm(t('admin:announce.confirm'))) return;
    setSending(true);
    try {
      const res = await authFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title_bn: titleBn,
          title_en: titleEn,
          body_bn: bodyBn,
          body_en: bodyEn,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        // Part of the list may already be notified, and the server says how many.
        setErrorMsg(/notified before/.test(data.error ?? '') ? data.error : t('common:load.actionFailed'));
        return;
      }
      setResultMsg(
        isBangla
          ? `সফলভাবে ${data.recipients} জন ব্যবহারকারীর কাছে পাঠানো হয়েছে।`
          : `Announcement sent to ${data.recipients} users.`
      );
      setTitleBn('');
      setTitleEn('');
      setBodyBn('');
      setBodyEn('');
    } catch {
      setErrorMsg(t('common:load.actionFailed'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-content-primary">
          {isBangla ? 'নোটিফিকেশন ও ঘোষণা' : 'Notifications & Announcements'}
        </h1>
        <p className="text-sm text-content-secondary">
          {isBangla
            ? 'সকল নিবন্ধিত ব্যবহারকারীর ইনবক্সে একসাথে ঘোষণা পাঠান।'
            : 'Send an in-app announcement to all registered users.'}
        </p>
      </div>

      <Card className="p-6 border border-stroke-subtle bg-app-card">
        <form onSubmit={handleBroadcast} className="space-y-4">
          <Input
            label={t('admin:announce.titleBn')}
            value={titleBn}
            maxLength={120}
            onChange={(e: any) => setTitleBn(e.target.value)}
            placeholder="যেমন: জরুরি আপডেট"
          />
          <Input
            label={t('admin:announce.titleEn')}
            value={titleEn}
            maxLength={120}
            onChange={(e: any) => setTitleEn(e.target.value)}
            placeholder="e.g. Important Update"
          />

          <div className="space-y-1.5">
            <label htmlFor="bodyBn" className="text-sm font-semibold text-content-primary">
              {t('admin:announce.bodyBn')}
            </label>
            <textarea
              id="bodyBn"
              maxLength={1000}
              value={bodyBn}
              onChange={(e) => setBodyBn(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-stroke-subtle bg-app-elevated px-3 py-2 text-sm text-content-primary"
              placeholder="আপনার বার্তা লিখুন..."
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="bodyEn" className="text-sm font-semibold text-content-primary">
              {t('admin:announce.bodyEn')}
            </label>
            <textarea
              id="bodyEn"
              maxLength={1000}
              value={bodyEn}
              onChange={(e) => setBodyEn(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-stroke-subtle bg-app-elevated px-3 py-2 text-sm text-content-primary"
              placeholder="Write your announcement message..."
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-400">
              {errorMsg}
            </div>
          )}
          {resultMsg && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-400">
              {resultMsg}
            </div>
          )}

          <Button type="submit" variant="primary" disabled={sending}>
            {sending
              ? isBangla
                ? 'পাঠানো হচ্ছে...'
                : 'Sending...'
              : isBangla
                ? 'সব ব্যবহারকারীকে পাঠান'
                : 'Broadcast to All Users'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
