'use client';

import React, { useEffect, useRef, useState } from 'react';
import { formatNumber, useLocale } from '@pranora/i18n';
import { Button, Card, Checkbox, ChevronDown, ConfirmModal, Input } from '@pranora/ui';
import { PageHeading } from '../../../../components/dashboard';
import { useSession } from '../../../../hooks/useSession';
import { AUDIENCE_ROLES, type AudienceRole } from '../../../../lib/announcementAudience';

export default function AdminAnnouncementsPage() {
  const { t, locale } = useLocale();
  const { authFetch } = useSession();

  const [titleBn, setTitleBn] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyBn, setBodyBn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [isForEveryone, setIsForEveryone] = useState(true);
  const [roles, setRoles] = useState<AudienceRole[]>([]);
  const [isListOpen, setIsListOpen] = useState(false);
  const audienceBox = useRef<HTMLDivElement>(null);
  const audienceButton = useRef<HTMLButtonElement>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isListOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!audienceBox.current?.contains(event.target as Node)) setIsListOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [isListOpen]);

  const toggleRole = (role: AudienceRole) => {
    setIsForEveryone(false);
    setRoles((current) =>
      AUDIENCE_ROLES.filter((other) => (other === role) !== current.includes(other))
    );
  };

  const askToSend = (e: React.FormEvent) => {
    e.preventDefault();
    setResultMsg(null);
    setErrorMsg(null);
    if (!(titleBn.trim() || titleEn.trim()) || !(bodyBn.trim() || bodyEn.trim())) {
      setErrorMsg(t('admin:announce.required'));
      return;
    }
    if (!isForEveryone && !roles.length) {
      setErrorMsg(t('admin:announce.chooseRole'));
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
          ...(!isForEveryone && { roles }),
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
      const count = Number(data.recipients) || 0;
      if (!count) {
        setErrorMsg(t('admin:announce.noOne'));
        return;
      }
      setResultMsg(t('admin:announce.sent', { count: formatNumber(count, locale) }));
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

  const audienceNames = roles.map((role) => t(`dash-core:roles.${role}`)).join(', ');

  return (
    <>
      <PageHeading
        title={t('dash-admin:nav.announcements')}
        text={t('admin:announce.subtitle')}
      />

      <Card className="max-w-2xl p-6 border border-stroke-subtle bg-app-card">
        <form onSubmit={askToSend} className="space-y-4">
          <div className="space-y-1.5">
            <span id="audience-label" className="text-sm font-semibold text-content-primary">
              {t('admin:announce.audience')}
            </span>
            <div
              ref={audienceBox}
              className="relative"
              onKeyDown={(event) => {
                if (event.key !== 'Escape' || !isListOpen) return;
                setIsListOpen(false);
                audienceButton.current?.focus();
              }}
              onBlur={(event) => {
                // Tab moved on to the next field
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
                  setIsListOpen(false);
                }
              }}
            >
              <button
                ref={audienceButton}
                type="button"
                aria-expanded={isListOpen}
                aria-controls="audience-list"
                aria-labelledby="audience-label audience-value"
                onClick={() => setIsListOpen(!isListOpen)}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-md border border-stroke-subtle bg-app-card px-3.5 py-2.5 text-left text-base text-content-primary hover:border-stroke-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-stroke-focus"
              >
                <span id="audience-value">
                  {isForEveryone
                    ? t('admin:announce.everyone')
                    : audienceNames || t('admin:announce.choose')}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-5 w-5 shrink-0 text-content-secondary transition-transform motion-reduce:transition-none ${isListOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div
                id="audience-list"
                role="group"
                aria-labelledby="audience-label"
                hidden={!isListOpen}
                className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-stroke-medium bg-app-card p-2 shadow-lg"
              >
                <Checkbox
                  className="w-full items-center rounded-lg px-2 hover:bg-app-elevated"
                  label={t('admin:announce.everyone')}
                  checked={isForEveryone}
                  onChange={() => {
                    setIsForEveryone(!isForEveryone);
                    setRoles([]);
                  }}
                />
                {AUDIENCE_ROLES.map((role) => (
                  <Checkbox
                    key={role}
                    className="w-full items-center rounded-lg px-2 hover:bg-app-elevated"
                    label={t(`dash-core:roles.${role}`)}
                    checked={roles.includes(role)}
                    onChange={() => toggleRole(role)}
                    aria-describedby="audience-help"
                  />
                ))}
              </div>
            </div>
            <p id="audience-help" className="text-sm text-content-secondary">
              {t('admin:announce.audienceHelp')}
            </p>
          </div>

          <Input
            label={t('admin:announce.titleBn')}
            value={titleBn}
            maxLength={120}
            onChange={(e) => setTitleBn(e.target.value)}
            placeholder="যেমন: জরুরি আপডেট"
          />
          <Input
            label={t('admin:announce.titleEn')}
            value={titleEn}
            maxLength={120}
            onChange={(e) => setTitleEn(e.target.value)}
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
            {t(`admin:announce.${sending ? 'sending' : isForEveryone ? 'send' : 'sendRoles'}`)}
          </Button>
        </form>
      </Card>

      <ConfirmModal
        isOpen={isConfirming}
        onClose={() => !sending && setIsConfirming(false)}
        onConfirm={handleBroadcast}
        title={t(`admin:announce.${isForEveryone ? 'confirmTitle' : 'confirmRolesTitle'}`)}
        message={[
          isForEveryone
            ? t('admin:announce.confirm')
            : t('admin:announce.confirmRoles', { roles: audienceNames }),
          ...preview,
        ].join('\n\n')}
        confirmLabel={t(`admin:announce.${isForEveryone ? 'send' : 'sendRoles'}`)}
        cancelLabel={t('common:actions.cancel')}
        variant="primary"
        loading={sending}
      />
    </>
  );
}
