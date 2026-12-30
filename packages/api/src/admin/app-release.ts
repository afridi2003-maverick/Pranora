export type { AppReleaseStatus, UpdateAppReleaseInput } from '@pranora/validation';
export { AppReleaseStatusSchema, appReleaseConfigSchema } from '@pranora/validation';

import { appReleaseConfigSchema } from '@pranora/validation';
import type { AppReleaseStatus, UpdateAppReleaseInput } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';

export interface AppReleaseConfig {
  id: 'default';
  status: AppReleaseStatus;
  version_label: string;
  android_url: string | null;
  ios_url: string | null;
  apk_url: string | null;
  release_note_en: string;
  release_note_bn: string;
  updated_at: string;
}

export const DEFAULT_APP_RELEASE_CONFIG: AppReleaseConfig = {
  id: 'default',
  status: 'in_progress',
  version_label: 'v1.0.0-beta',
  android_url: null,
  ios_url: null,
  apk_url: null,
  // The same words as common:getApp.apkText, which the website shows until a note is written
  release_note_en: 'Download the Android app here for free. It is about 107 MB, so Wi-Fi is best.',
  release_note_bn:
    'অ্যান্ড্রয়েড অ্যাপটি এখান থেকে ফ্রি নামান। সাইজ প্রায় ১০৭ MB, তাই Wi-Fi ব্যবহার করলে ভালো।',
  updated_at: '2026-12-21T00:00:00Z',
};

/** What the database and older versions filled in by themselves. Nobody wrote these. */
const UNWRITTEN_NOTES = [
  'Pranora mobile app update.',
  'প্রাণোরা মোবাইল অ্যাপ আপডেট।',
  'Pranora mobile app for iOS and Android is currently in active beta testing.',
  'Pranora mobile app for iOS and Android is currently in active development.',
  'প্রাণোরার অ্যান্ড্রয়েড ও আইওএস মোবাইল অ্যাপ বর্তমানে বিটা পরীক্ষায় রয়েছে।',
  'প্রাণোরার অ্যান্ড্রয়েড ও আইওএস মোবাইল অ্যাপ বর্তমানে নির্মাণাধীন ও বিটা পরীক্ষায় রয়েছে।',
];

type NoteKey = 'release_note_en' | 'release_note_bn';

/** The saved note, or the website's own text while nobody has written one. */
export function savedNote(note: string | null | undefined, key: NoteKey): string {
  const text = note?.trim();
  return !text || UNWRITTEN_NOTES.includes(text) ? DEFAULT_APP_RELEASE_CONFIG[key] : text;
}

/** The note a super admin wrote, or null when it is still the website's own text. */
export function writtenNote(config: AppReleaseConfig, key: NoteKey): string | null {
  const text = savedNote(config[key], key);
  return text === DEFAULT_APP_RELEASE_CONFIG[key] ? null : text;
}

/** The APK offered until a super admin saves a link. Expo deletes the file on that day. */
const BUILT_IN_APK = {
  url: 'https://expo.dev/artifacts/eas/NCZxfnF_lFnLza0Zqw17SRr4Y8-pj3QaFUO9uluxa0w.apk',
  until: '2027-01-13T16:03:42Z',
};

/** Only when no link was ever saved: a saved link that is not public stays hidden. */
export function builtInApkUrl(config: AppReleaseConfig, now = new Date()): string | null {
  if (config.android_url || config.ios_url || config.apk_url) return null;
  return now < new Date(BUILT_IN_APK.until) ? BUILT_IN_APK.url : null;
}

/** For the settings form: a failed load throws, so defaults are never saved over real settings. */
export async function loadAppReleaseConfig(
  client: TypedSupabaseClient | null | undefined
): Promise<AppReleaseConfig> {
  if (!client) return DEFAULT_APP_RELEASE_CONFIG;

  const { data, error } = await (client as any)
    .from('app_release_config')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  if (error) throw new Error(`Failed to load app release config: ${error.message}`);
  if (!data) return DEFAULT_APP_RELEASE_CONFIG;

  return {
    id: 'default',
    status: data.status === 'public' ? 'public' : 'in_progress',
    version_label: data.version_label ?? DEFAULT_APP_RELEASE_CONFIG.version_label,
    android_url: data.android_url ?? null,
    ios_url: data.ios_url ?? null,
    apk_url: data.apk_url ?? null,
    release_note_en: savedNote(data.release_note_en, 'release_note_en'),
    release_note_bn: savedNote(data.release_note_bn, 'release_note_bn'),
    updated_at: data.updated_at ?? DEFAULT_APP_RELEASE_CONFIG.updated_at,
  };
}

/** For visitors: shows the defaults when the settings cannot be read. */
export async function getAppReleaseConfig(
  client: TypedSupabaseClient | null | undefined
): Promise<AppReleaseConfig> {
  try {
    return await loadAppReleaseConfig(client);
  } catch {
    return DEFAULT_APP_RELEASE_CONFIG;
  }
}

export async function updateAppReleaseConfig(
  client: TypedSupabaseClient | null | undefined,
  input: UpdateAppReleaseInput
): Promise<AppReleaseConfig> {
  const parsed = appReleaseConfigSchema.parse(input);

  if (!client) {
    return {
      ...DEFAULT_APP_RELEASE_CONFIG,
      status: parsed.status,
      version_label: parsed.version_label,
      android_url: parsed.android_url || null,
      ios_url: parsed.ios_url || null,
      apk_url: parsed.apk_url || null,
      release_note_en:
        parsed.release_note_en || DEFAULT_APP_RELEASE_CONFIG.release_note_en,
      release_note_bn:
        parsed.release_note_bn || DEFAULT_APP_RELEASE_CONFIG.release_note_bn,
      updated_at: new Date().toISOString(),
    };
  }

  const { data, error } = await (
    client.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: any; error: { message: string } | null }>
  )('update_app_release_config', {
    p_status: parsed.status,
    p_version_label: parsed.version_label,
    p_android_url: parsed.android_url || null,
    p_ios_url: parsed.ios_url || null,
    p_apk_url: parsed.apk_url || null,
    p_release_note_en: parsed.release_note_en || null,
    p_release_note_bn: parsed.release_note_bn || null,
  });

  if (error) {
    throw new Error(`Failed to update app release config: ${error.message}`);
  }

  return {
    id: 'default',
    status: data?.status === 'public' ? 'public' : 'in_progress',
    version_label: data?.version_label ?? parsed.version_label,
    android_url: data?.android_url ?? null,
    ios_url: data?.ios_url ?? null,
    apk_url: data?.apk_url ?? null,
    release_note_en: savedNote(data?.release_note_en ?? parsed.release_note_en, 'release_note_en'),
    release_note_bn: savedNote(data?.release_note_bn ?? parsed.release_note_bn, 'release_note_bn'),
    updated_at: data?.updated_at ?? new Date().toISOString(),
  };
}
