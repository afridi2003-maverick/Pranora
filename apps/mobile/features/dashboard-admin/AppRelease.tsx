import React, { useEffect, useState } from 'react';
import {
  appReleaseConfigSchema,
  loadAppReleaseConfig,
  updateAppReleaseConfig,
  type AppReleaseConfig,
  type AppReleaseStatus,
} from '@pranora/api';
import { useLocale } from '@pranora/i18n';
import { LoadGate } from '../../components/LoadGate';
import { AppTextField } from '../../components/ui';
import { useLiveData } from '../../hooks/useLiveData';
import { Btn, Choices, Notice, Page, Txt } from '../payments/kit';

const LINKS = { android_url: 'android', ios_url: 'ios', apk_url: 'apk' } as const;
type LinkName = keyof typeof LINKS;

/** Whether people can download the app from the website, and from where. */
export function AppRelease() {
  const { t } = useLocale();
  const text = (key: string) => t(`dash-admin:super.release.${key}`);
  const [saved, state] = useLiveData<AppReleaseConfig | null>(loadAppReleaseConfig, {
    empty: null,
    sample: null,
  });
  const [values, setValues] = useState<AppReleaseConfig | null>(null);
  const [badLinks, setBadLinks] = useState<string[]>([]);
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
    const link = (name: LinkName) => values[name]?.trim() || null;
    const input = {
      status: values.status,
      version_label: values.version_label.trim() || 'v1.0.0',
      android_url: link('android_url'),
      ios_url: link('ios_url'),
      apk_url: link('apk_url'),
      release_note_en: values.release_note_en.trim(),
      release_note_bn: values.release_note_bn.trim(),
    };
    if (input.status === 'public' && !input.android_url && !input.ios_url && !input.apk_url) {
      setNotice(text('needsLink'));
      return;
    }
    const checked = appReleaseConfigSchema.safeParse(input);
    setBadLinks(checked.success ? [] : checked.error.issues.map((issue) => String(issue.path[0])));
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
            <Txt bold>{text('status')}</Txt>
            <Choices<AppReleaseStatus>
              value={values.status}
              onChange={(status) => set({ status })}
              options={[
                { id: 'in_progress', label: text('in_progress') },
                { id: 'public', label: text('public') },
              ]}
            />
            <AppTextField
              label={text('version')}
              value={values.version_label}
              maxLength={40}
              onChangeText={(version_label) => set({ version_label })}
            />
            {(Object.keys(LINKS) as LinkName[]).map((name) => (
              <AppTextField
                key={name}
                label={text(LINKS[name])}
                value={values[name] ?? ''}
                onChangeText={(value) => set({ [name]: value })}
                error={badLinks.includes(name) ? text('badLink') : undefined}
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
              />
            ))}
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
