'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card, Chip } from '@pranora/ui';

interface SettingItem {
  key: string;
  labelBn: string;
  labelEn: string;
  descriptionEn: string;
  value: boolean | string | number;
  updatedAt: string;
}

export default function AdminSettingsPage() {
  const { isBangla } = useLocale();
  const [settings, setSettings] = useState<SettingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/admin/settings', {
        credentials: 'include',
        cache: 'no-store',
      });
      const json = (await resp.json()) as { settings?: SettingItem[]; error?: string };
      if (!resp.ok) throw new Error(json.error || 'Failed to load settings.');
      setSettings(json.settings ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const handleToggle = async (item: SettingItem) => {
    const nextValue = typeof item.value === 'boolean' ? !item.value : item.value;
    setSavingKey(item.key);
    setError(null);
    try {
      const resp = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ key: item.key, value: nextValue }),
      });
      const json = (await resp.json()) as { setting?: SettingItem; error?: string };
      if (!resp.ok || !json.setting) throw new Error(json.error || 'Update failed.');
      setSettings((prev) => prev.map((s) => (s.key === item.key ? json.setting! : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update setting.');
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-content-primary">
          ⚙️ {isBangla ? 'অ্যাপ সেটিংস ও কনফিগারেশন' : 'App Settings & Feature Flags'}
        </h1>
        <p className="text-xs text-content-secondary">
          {isBangla
            ? 'মেইনটেন্যান্স মোড, রেজিস্ট্রেশন ও ফিচার ফ্ল্যাগ নিয়ন্ত্রণ করুন'
            : 'Toggle maintenance mode, user registration, and platform feature flags'}
        </p>
      </div>

      {error && (
        <div className="p-3 text-sm rounded-lg border border-red-300 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-app-card border border-stroke-subtle animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {settings.map((s) => {
            const enabled = Boolean(s.value);
            return (
              <Card
                key={s.key}
                className="p-4 bg-app-card border border-stroke-subtle flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-content-primary">
                      {isBangla ? s.labelBn : s.labelEn}
                    </span>
                    <Chip variant={enabled ? 'success' : 'neutral'} size="sm">
                      {enabled ? 'ON' : 'OFF'}
                    </Chip>
                  </div>
                  <p className="text-xs text-content-secondary">{s.descriptionEn}</p>
                  <p className="text-[11px] font-mono text-content-secondary">{s.key}</p>
                </div>

                <Button
                  size="sm"
                  variant={enabled ? 'danger' : 'primary'}
                  disabled={savingKey === s.key}
                  onClick={() => void handleToggle(s)}
                >
                  {savingKey === s.key
                    ? '...'
                    : enabled
                    ? isBangla
                      ? 'বন্ধ করুন'
                      : 'Disable'
                    : isBangla
                    ? 'চালু করুন'
                    : 'Enable'}
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
