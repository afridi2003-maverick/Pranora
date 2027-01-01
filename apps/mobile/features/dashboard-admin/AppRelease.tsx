import React, { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import {
  APP_STORES,
  appReleaseConfigSchema,
  loadAppReleaseConfig,
  updateAppReleaseConfig,
  type AppReleaseConfig,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { useTheme } from '../../theme/ThemeProvider';
import { Btn, Card, Notice, Page, Txt } from '../payments/kit';

const NAMES = { android: 'showAndroid', ios: 'showIos', apk: 'showApk' } as const;

/** Which downloads the landing page of the website shows, and where they lead. */
export function AppRelease() {
  const { t } = useLocale();
  const { colors } = useTheme();
  const text = (key: string) => t(`dash-admin:super.release.${key}`);
  const [saved, state] = useLiveData<AppReleaseConfig | null>(loadAppReleaseConfig, {
    empty: null,
    sample: null,
  });
  const [values, setValues] = useState<AppReleaseConfig | null>(null);
  const [linkErrors, setLinkErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Coming back to the screen loads again; what was typed but not saved stays
  useEffect(() => {
    if (saved) setValues((current) => current ?? saved);
  }, [saved]);

  const set = (change: Partial<AppReleaseConfig>) =>
    setValues((current) => current && { ...current, ...change });

  const save = async () => {
    if (!values) return;
    setNotice(null);
    const input = {
      ...values,
      version_label: values.version_label.trim() || 'v1.0.0',
      android_url: values.android_url?.trim() || null,
      ios_url: values.ios_url?.trim() || null,
      apk_url: values.apk_url?.trim() || null,
      release_note_en: values.release_note_en.trim(),
      release_note_bn: values.release_note_bn.trim(),
    };
    const checked = appReleaseConfigSchema.safeParse(input);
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
    setBusy(true);
    const { error } = await state.save(async (client) => {
      await updateAppReleaseConfig(client, checked.data);
    });
    setBusy(false);
    setNotice(error ?? text('saved'));
  };

  return (
    <Page title={text('title')} subtitle={text('subtitle')}>
      <LoadGate state={state}>
        {values && (
          <>
            {APP_STORES.map((store) => (
              <Card key={store}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
                  <View style={{ flex: 1 }}>
                    <Txt bold>{text(NAMES[store])}</Txt>
                    <Txt size={13} tone="textSecondary">
                      {text(values[`${store}_on`] ? 'on' : 'off')}
                    </Txt>
                  </View>
                  <Switch
                    value={values[`${store}_on`]}
                    onValueChange={(next) => set({ [`${store}_on`]: next })}
                    accessibilityLabel={text(NAMES[store])}
                    trackColor={{ true: colors.accent }}
                  />
                </View>
                <AppTextField
                  label={text(store)}
                  value={values[`${store}_url`] ?? ''}
                  onChangeText={(value) => set({ [`${store}_url`]: value })}
                  error={linkErrors[`${store}_url`]}
                  keyboardType="url"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </Card>
            ))}
            <AppTextField
              label={text('version')}
              value={values.version_label}
              maxLength={40}
              onChangeText={(version_label) => set({ version_label })}
            />
            <AppTextField
              label={text('noteBn')}
              value={values.release_note_bn}
              maxLength={300}
              multiline
              onChangeText={(release_note_bn) => set({ release_note_bn })}
            />
            <AppTextField
              label={text('noteEn')}
              value={values.release_note_en}
              maxLength={300}
              multiline
              onChangeText={(release_note_en) => set({ release_note_en })}
            />
            <Notice text={notice} />
            <Btn label={text('save')} disabled={busy} onPress={() => void save()} />
          </>
        )}
      </LoadGate>
    </Page>
  );
}
