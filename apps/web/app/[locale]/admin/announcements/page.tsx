'use client';

import React, { useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, ConfirmModal, Input } from '@pranora/ui';
import { PageHeading } from '../../../../components/dashboard';
import { useSession } from '../../../../hooks/useSession';

export default function AdminAnnouncementsPage() {
  const { t, locale, isBangla } = useLocale();
  const { authFetch } = useSession();

  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyBn, setBodyBn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const askToSend = (e: React.FormEvent) => {
    e.preventDefault();
    setResultMsg(null);
    setErrorMsg(null);
    if (!(titleBn.trim() || titleEn.trim()) || !(bodyBn.trim() || bodyEn.trim())) {
      setErrorMsg(t('admin:announce.required'));
      return;
    }
    setIsConfirming(true);
  };

  const handleBroadcast = async () => {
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
        setErrorMsg(
          /notified before/.test(data.error ?? '') ? data.error : t('common:load.actionFailed')
        );
        return;
      }
      setResultMsg(
        t('admin:announce.sent', { count: formatNumber(Number(data.recipients) || 0, locale) })
      );
      setTitleBn('');
      setTitleEn('');
      setBodyBn('');
      setBodyEn('');
    } catch {
      setErrorMsg(t('common:load.actionFailed'));
    } finally {
      setSending(false);
      setIsConfirming(false);
    }
  };

  // The same text the server sends: a missing language falls back to the other one
  const preview = [
    `${titleBn.trim() || titleEn.trim()}\n${bodyBn.trim() || bodyEn.trim()}`,
    `${titleEn.trim() || titleBn.trim()}\n${bodyEn.trim() || bodyBn.trim()}`,
  ].filter((text, index, all) => all.indexOf(text) === index);

  return (
    <>
      <PageHeading
        title={t('dash-admin:nav.announcements')}
        text={
          isBangla
            ? 'নিবন্ধিত সব ব্যবহারকারীর ইনবক্সে একসাথে ঘোষণা পাঠান।'
            : 'Send an in-app announcement to all registered users.'
        }
      />

      <Card className="max-w-2xl p-6 border border-stroke-subtle bg-app-card">
        <form onSubmit={askToSend} className="space-y-4">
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
              className="w-full rounded-xl border border-stroke-subtle bg-app-card px-3 py-2 text-base text-content-primary"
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
              className="w-full rounded-xl border border-stroke-subtle bg-app-card px-3 py-2 text-base text-content-primary"
              placeholder="Write your announcement message..."
            />
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-lg bg-danger-soft border border-danger-line p-3 text-base text-danger">
              {errorMsg}
            </div>
          )}
          {resultMsg && (
            <div role="status" className="rounded-lg bg-app-tinted border border-stroke-medium p-3 text-base text-accent">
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

      <ConfirmModal
        isOpen={isConfirming}
        onClose={() => !sending && setIsConfirming(false)}
        onConfirm={handleBroadcast}
        title={t('admin:announce.confirmTitle')}
        message={[t('admin:announce.confirm'), ...preview].join('\n\n')}
        confirmLabel={t('admin:announce.send')}
        cancelLabel={t('common:actions.cancel')}
        variant="primary"
        loading={sending}
      />
    </>
  );
}
