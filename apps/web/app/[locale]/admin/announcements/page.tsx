'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip, EmptyState, Input, Textarea } from '@pranora/ui';

interface AnnouncementItem {
  id: string;
  titleBn: string;
  titleEn: string;
  bodyBn: string;
  bodyEn: string;
  audience: string;
  sentCount: number;
  createdByName: string | null;
  createdAt: string;
}

export default function AdminAnnouncementsPage() {
  const { isBangla } = useLocale();
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyBn, setBodyBn] = useState('');
  const [audience, setAudience] = useState('all');

  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/announcements', {
        credentials: 'include',
        cache: 'no-store',
      });
      const json = (await resp.json()) as {
        announcements?: AnnouncementItem[];
        error?: string;
      };
      if (!resp.ok) throw new Error(json.error || 'Failed to load announcements.');
      setItems(json.announcements ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const resp = await fetch('/api/admin/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ titleEn, titleBn, bodyEn, bodyBn, audience }),
      });
      const json = (await resp.json()) as {
        success?: boolean;
        announcement?: AnnouncementItem;
        error?: string;
      };
      if (!resp.ok || !json.success) throw new Error(json.error || 'Broadcast failed.');

      setTitleEn('');
      setTitleBn('');
      setBodyEn('');
      setBodyBn('');
      setSuccessMsg(
        isBangla
          ? `ঘোষণা সফলভাবে পাঠানো হয়েছে (প্রাপক: ${json.announcement?.sentCount ?? 0})`
          : `Announcement broadcast sent to ${json.announcement?.sentCount ?? 0} active users.`
      );
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Broadcast failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-content-primary">
          📢 {isBangla ? 'নোটিফিকেশন ও ঘোষণা' : 'Notifications & Announcements'}
        </h1>
        <p className="text-xs text-content-secondary">
          {isBangla
            ? 'সকল বা নির্দিষ্ট গ্রুপের ব্যবহারকারীদের কাছে একসাথে বার্তা পাঠান'
            : 'Broadcast platform-wide alerts or announcements to all or filtered user groups'}
        </p>
      </div>

      <Card className="p-5 bg-app-card border border-stroke-subtle">
        <form onSubmit={handleBroadcast} className="space-y-4">
          {error && (
            <div className="p-3 text-sm rounded-lg border border-red-300 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="p-3 text-sm rounded-lg border border-green-300 bg-green-50 dark:bg-green-900/30 text-green-700 dark:text-green-200">
              {successMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Title (English) *
              </label>
              <Input
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Scheduled maintenance notice"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                শিরোনাম (বাংলা)
              </label>
              <Input
                value={titleBn}
                onChange={(e) => setTitleBn(e.target.value)}
                placeholder="মেইনটেন্যান্স বিজ্ঞপ্তি"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                Message Body (English) *
              </label>
              <Textarea
                rows={3}
                value={bodyEn}
                onChange={(e) => setBodyEn(e.target.value)}
                placeholder="Write announcement details..."
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-content-secondary mb-1">
                বিস্তারিত (বাংলা)
              </label>
              <Textarea
                rows={3}
                value={bodyBn}
                onChange={(e) => setBodyBn(e.target.value)}
                placeholder="বাংলা বার্তা লিখুন..."
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-content-secondary">Audience:</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-stroke-subtle bg-app-bg text-sm text-content-primary"
              >
                <option value="all">{isBangla ? 'সকল ব্যবহারকারী' : 'All Active Users'}</option>
                <option value="owner">Owners / Users</option>
                <option value="provider">Providers / Clinics</option>
                <option value="vet">Veterinarians</option>
                <option value="shelter">Shelters</option>
                <option value="rescuer">Rescuers</option>
              </select>
            </div>

            <Button type="submit" variant="primary" size="md" isLoading={sending}>
              📢 {isBangla ? 'সবার কাছে পাঠান' : 'Broadcast Announcement'}
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-bold text-content-primary">
          {isBangla ? 'পূর্ববর্তী ঘোষণাসমূহ' : 'Sent Announcements History'}
        </h2>
        {loading ? (
          <div className="h-24 rounded-xl bg-app-card border border-stroke-subtle animate-pulse" />
        ) : items.length === 0 ? (
          <EmptyState
            title={isBangla ? 'কোনো ঘোষণা নেই' : 'No Announcements Yet'}
            description={isBangla ? 'উপরের ফর্ম ব্যবহার করে প্রথম ঘোষণা পাঠান।' : 'Broadcast your first announcement above.'}
          />
        ) : (
          items.map((a) => (
            <Card key={a.id} className="p-4 bg-app-card border border-stroke-subtle space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-sm text-content-primary">
                  {isBangla ? a.titleBn : a.titleEn}
                </span>
                <div className="flex items-center gap-2">
                  <Chip variant="info" size="sm">
                    {a.audience}
                  </Chip>
                  <Chip variant="success" size="sm">
                    {a.sentCount} {isBangla ? 'জন প্রাপক' : 'recipients'}
                  </Chip>
                </div>
              </div>
              <p className="text-xs text-content-secondary">{isBangla ? a.bodyBn : a.bodyEn}</p>
              <div className="text-[11px] text-content-secondary">
                {new Date(a.createdAt).toLocaleString()} • {a.createdByName || 'Admin'}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
