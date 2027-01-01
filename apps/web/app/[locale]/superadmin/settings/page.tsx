'use client';

import React, { useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { Button } from '@pranora/ui';
import { DashboardSection, PageHeading } from '@/components/dashboard';
import { LoadGate } from '@/components/LoadGate';
import { useToast } from '@/components/ToastProvider';
import { useAdminApi } from '@/hooks/useAdminApi';
import { useSession } from '@/hooks/useSession';
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_MAINTENANCE,
  type FeatureFlag,
  type FeatureFlags,
  type MaintenanceSetting,
} from '@/lib/appSettings';

type SettingRow =
  | { key: 'maintenance_mode'; value: MaintenanceSetting }
  | { key: 'feature_flags'; value: Partial<FeatureFlags> };

interface SettingsResponse {
  settings: SettingRow[];
  needsMigration: boolean;
}

/** The switches shown here. The others keep their saved value, and saving leaves them as they are. */
const SHOWN: FeatureFlag[] = ['ai_vet', 'ai_call'];

const EMPTY: SettingsResponse = { settings: [], needsMigration: false };
const boxClass = 'h-6 w-6 shrink-0 cursor-pointer accent-green-600';
const rowClass =
  'flex min-h-[48px] cursor-pointer items-center justify-between gap-4 py-2 text-base text-content-primary';

export default function PlatformSettingsPage() {
  const { t } = useLocale();
  const { authFetch } = useSession();
  const { showToast } = useToast();
  const [data, state] = useAdminApi<SettingsResponse>('/api/superadmin/settings', EMPTY);

  const [maintenance, setMaintenance] = useState<MaintenanceSetting>(DEFAULT_MAINTENANCE);
  const [features, setFeatures] = useState<FeatureFlags>(DEFAULT_FEATURE_FLAGS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const text = (key: string) => t(`dash-admin:super.settings.${key}`);

  useEffect(() => {
    for (const row of data.settings) {
      if (row.key === 'maintenance_mode') setMaintenance(row.value);
      if (row.key === 'feature_flags') setFeatures({ ...DEFAULT_FEATURE_FLAGS, ...row.value });
    }
  }, [data]);

  const save = async (key: SettingRow['key'], value: MaintenanceSetting | FeatureFlags) => {
    setSaving(true);
    setError(null);
    try {
      const res = await authFetch('/api/superadmin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ key, value }),
      });
      if (!res.ok) throw new Error();
      showToast({ type: 'success', message: text('saved') });
    } catch {
      setError(t('common:load.actionFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeading title={text('title')} text={text('subtitle')} />
      <LoadGate state={state}>
        {data.needsMigration && (
          <p className="rounded-2xl border border-warning-line bg-warning-soft p-4 text-base text-warning">
            {text('needsMigration')}
          </p>
        )}
        {error && (
          <p role="alert" className="text-base font-medium text-danger">
            {error}
          </p>
        )}
        <DashboardSection title={text('maintenance')}>
          <div className="max-w-2xl space-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-5">
            <label className={rowClass}>
              {text('maintenanceLabel')}
              <input
                type="checkbox"
                checked={maintenance.enabled}
                onChange={(e) => setMaintenance((m) => ({ ...m, enabled: e.target.checked }))}
                className={boxClass}
              />
            </label>
            <p className="text-sm text-content-secondary">{text('maintenanceHelp')}</p>
            <Button disabled={saving} onClick={() => save('maintenance_mode', maintenance)}>
              {text('saveMaintenance')}
            </Button>
          </div>
        </DashboardSection>
        <DashboardSection title={text('features')}>
          <div className="max-w-2xl space-y-3 rounded-2xl border border-stroke-subtle bg-app-card p-5">
            <div className="divide-y divide-stroke-subtle">
              {SHOWN.map((key) => (
                <label key={key} className={rowClass}>
                  {t(`admin:settings.feature.${key}`)}
                  <input
                    type="checkbox"
                    checked={features[key]}
                    onChange={(e) => setFeatures((f) => ({ ...f, [key]: e.target.checked }))}
                    className={boxClass}
                  />
                </label>
              ))}
            </div>
            <Button disabled={saving} onClick={() => save('feature_flags', features)}>
              {text('saveFeatures')}
            </Button>
          </div>
        </DashboardSection>
      </LoadGate>
    </>
  );
}
