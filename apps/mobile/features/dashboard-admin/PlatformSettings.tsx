import React, { useEffect, useState } from 'react';
import { useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { SwitchRow } from '../../components/SwitchRow';
import { AppSection } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { readSettings, type AppSettings, type FeatureFlag } from '../../lib/appSettings';
import { webApi } from '../../lib/web-api';
import { Btn, Card, Notice, Page, Txt } from '../payments/kit';

const PATH = '/api/superadmin/settings';

interface SettingsAnswer {
  settings: Array<{ key: string; value: unknown }>;
  needsMigration: boolean;
}

/** Maintenance mode and the switches of each part. They change the website and the app. */
export function PlatformSettings() {
  const { t } = useLocale();
  const text = (key: string) => t(`dash-admin:super.settings.${key}`);
  const [data, state] = useLiveData<SettingsAnswer | null>((client) => webApi(client, PATH), {
    empty: null,
    sample: null,
  });
  const [values, setValues] = useState<AppSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Coming back to the screen loads again; what was switched but not saved stays
  useEffect(() => {
    if (!data) return;
    setValues(
      (current) =>
        current ??
        readSettings(Object.fromEntries(data.settings.map((row) => [row.key, row.value])))
    );
  }, [data]);

  const save = async (key: keyof AppSettings) => {
    if (!values) return;
    setBusy(true);
    const { error } = await state.save(async (client) => {
      await webApi(client, PATH, { method: 'PATCH', body: { key, value: values[key] } });
    });
    setBusy(false);
    setNotice(error ?? text('saved'));
  };

  return (
    <Page title={text('title')} subtitle={text('subtitle')}>
      <Notice text={notice} />
      <LoadGate state={state}>
        {data?.needsMigration && <Notice text={text('needsMigration')} />}
        {values && (
          <>
            <AppSection title={text('maintenance')}>
              <Card>
                <SwitchRow
                  label={text('maintenanceLabel')}
                  value={values.maintenance_mode.enabled}
                  onChange={(enabled) =>
                    setValues({
                      ...values,
                      maintenance_mode: { ...values.maintenance_mode, enabled },
                    })
                  }
                />
                <Txt size={13} tone="textSecondary">
                  {text('maintenanceHelp')}
                </Txt>
                <Btn
                  label={text('saveMaintenance')}
                  disabled={busy}
                  onPress={() => void save('maintenance_mode')}
                />
              </Card>
            </AppSection>
            <AppSection title={text('features')}>
              <Card>
                {(Object.keys(values.feature_flags) as FeatureFlag[]).map((key) => (
                  <SwitchRow
                    key={key}
                    label={t(`admin:settings.feature.${key}`)}
                    value={values.feature_flags[key]}
                    onChange={(isOn) =>
                      setValues({
                        ...values,
                        feature_flags: { ...values.feature_flags, [key]: isOn },
                      })
                    }
                  />
                ))}
                <Btn
                  label={text('saveFeatures')}
                  disabled={busy}
                  onPress={() => void save('feature_flags')}
                />
              </Card>
            </AppSection>
          </>
        )}
      </LoadGate>
    </Page>
  );
}
