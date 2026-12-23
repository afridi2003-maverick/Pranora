'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button, Card } from '@pranora/ui';
import { useSession } from '../../../../hooks/useSession';

export default function AdminSettingsPage() {
  const { isBangla } = useLocale();
  const { authFetch } = useSession();

  const [maintenance, setMaintenance] = useState<{
    enabled: boolean;
    message_bn: string;
    message_en: string;
  }>({
    enabled: false,
    message_bn: 'রক্ষণাবেক্ষণ চলছে। কিছুক্ষণ পরে চেষ্টা করুন।',
    message_en: 'Maintenance in progress. Please check back soon.',
  });
  const [features, setFeatures] = useState<Record<string, boolean>>({});
  const [needsMigration, setNeedsMigration] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/settings');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load settings');
      setNeedsMigration(Boolean(data.needsMigration));
      for (const s of data.settings || []) {
        if (s.key === 'maintenance_mode') setMaintenance(s.value);
        if (s.key === 'feature_flags') setFeatures(s.value || {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load settings');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const saveSetting = async (key: 'maintenance_mode' | 'feature_flags', value: Record<string, unknown>) => {
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ key, value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save setting');
      setNotice(isBangla ? 'সেটিংস সংরক্ষণ করা হয়েছে।' : 'Settings saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-8 text-center text-sm text-content-secondary animate-pulse">
        {isBangla ? 'সেটিংস লোড হচ্ছে...' : 'Loading settings...'}
      </Card>
    );
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-content-primary">
          {isBangla ? 'অ্যাপ সেটিংস' : 'App Settings'}
        </h1>
        <p className="text-sm text-content-secondary">
          {isBangla
            ? 'মেইনটেন্যান্স মোড ও বিভিন্ন ফিচার চালু বা বন্ধ করুন।'
            : 'Toggle maintenance mode and control app feature modules.'}
        </p>
      </div>

      {needsMigration && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
          Run migration <code>20261221223000_admin_panel_rbac_settings.sql</code> on Supabase Cloud to persist changes.
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-400">
          {notice}
        </div>
      )}

      {/* Maintenance Mode */}
      <Card className="p-6 border border-stroke-subtle bg-app-card space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-content-primary">
              {isBangla ? 'মেইনটেন্যান্স মোড' : 'Maintenance Mode'}
            </h2>
            <p className="text-xs text-content-secondary">
              {isBangla ? 'চালু করলে সাধারণ ব্যবহারকারীরা সাময়িক নোটিশ দেখবেন।' : 'Temporarily restrict normal access during updates.'}
            </p>
          </div>
          <input
            type="checkbox"
            checked={maintenance.enabled}
            onChange={(e) => setMaintenance((m) => ({ ...m, enabled: e.target.checked }))}
            className="w-5 h-5 accent-[#2F6B45] cursor-pointer"
          />
        </div>
        <Button
          size="sm"
          variant="primary"
          disabled={saving}
          onClick={() => saveSetting('maintenance_mode', maintenance)}
        >
          {isBangla ? 'সংরক্ষণ করুন' : 'Save Maintenance Mode'}
        </Button>
      </Card>

      {/* Feature Flags */}
      <Card className="p-6 border border-stroke-subtle bg-app-card space-y-4">
        <h2 className="text-base font-semibold text-content-primary">
          {isBangla ? 'ফিচার টগল' : 'Feature Flags'}
        </h2>
        <div className="divide-y divide-stroke-subtle">
          {Object.entries(features).map(([key, enabled]) => (
            <label
              key={key}
              className="py-3 flex items-center justify-between gap-4 cursor-pointer"
            >
              <span className="text-sm font-medium text-content-primary capitalize">
                {key.replace(/_/g, ' ')}
              </span>
              <input
                type="checkbox"
                checked={Boolean(enabled)}
                onChange={(e) =>
                  setFeatures((prev) => ({ ...prev, [key]: e.target.checked }))
                }
                className="w-5 h-5 accent-[#2F6B45] cursor-pointer"
              />
            </label>
          ))}
        </div>
        <Button
          size="sm"
          variant="primary"
          disabled={saving}
          onClick={() => saveSetting('feature_flags', features)}
        >
          {isBangla ? 'ফিচার সেটিংস সংরক্ষণ করুন' : 'Save Feature Flags'}
        </Button>
      </Card>
    </div>
  );
}
