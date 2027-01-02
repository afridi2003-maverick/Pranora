export type { AppStore, UpdateAppReleaseInput } from '@pranora/validation';
export { APP_STORES, appReleaseConfigSchema } from '@pranora/validation';

import { APP_STORES, appReleaseConfigSchema } from '@pranora/validation';
import type { AppStore, UpdateAppReleaseInput } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';

export interface AppReleaseConfig {
  id: 'default';
  version_label: string;
  android_url: string | null;
  ios_url: string | null;
  apk_url: string | null;
  /** Shown on the landing page. A link that is off stays saved. */
  android_on: boolean;
  ios_on: boolean;
  apk_on: boolean;
  release_note_en: string;
  release_note_bn: string;
  updated_at: string;
}

/** The current APK. Expo deletes the file on that day, and then it is no longer offered. */
export const CURRENT_APK = {
  url: 'https://expo.dev/artifacts/eas/dgZL5RfTI-5yrZ6K5xWqYpIp_f4i3dZrP75YIGWbGjg.apk',
  until: '2027-01-15T18:48:26Z',
};

/** APKs the website offered before. The database may still hold one; the current APK replaces it. */
const EARLIER_APKS = [
  'https://expo.dev/artifacts/eas/a1sgcCOW4fm8n-WEzdQ3TtfklIYZTc-PWEBVDagllYQ.apk',
];

export const DEFAULT_APP_RELEASE_CONFIG: AppReleaseConfig = {
  id: 'default',
  version_label: 'v1.0.0-beta',
  android_url: null,
  ios_url: null,
  apk_url: CURRENT_APK.url,
  android_on: false,
  ios_on: false,
  apk_on: true,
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

/** The links that are switched on and still work. */
export function appDownloads(
  config: AppReleaseConfig,
  now = new Date()
): Record<AppStore, string | null> {
  const open = (store: AppStore) => {
    const url = config[`${store}_on`] ? config[`${store}_url`] : null;
    return url === CURRENT_APK.url && now >= new Date(CURRENT_APK.until) ? null : url;
  };
  return { android: open('android'), ios: open('ios'), apk: open('apk') };
}

/** One saved row. A database without the switches yet has only a status for all links together. */
export function readAppRelease(row: Record<string, any>): AppReleaseConfig {
  const links = {
    android_url: row.android_url || null,
    ios_url: row.ios_url || null,
    apk_url: EARLIER_APKS.includes(row.apk_url) ? CURRENT_APK.url : row.apk_url || null,
  };
  const hasSwitches = typeof row.apk_on === 'boolean';
  const neverSaved = !hasSwitches && !links.android_url && !links.ios_url && !links.apk_url;
  const isOn = (store: AppStore): boolean =>
    hasSwitches
      ? row[`${store}_on`] === true
      : row.status === 'public' && links[`${store}_url`] !== null;
  return {
    id: 'default',
    version_label: row.version_label ?? DEFAULT_APP_RELEASE_CONFIG.version_label,
    ...links,
    android_on: isOn('android'),
    ios_on: isOn('ios'),
    apk_on: isOn('apk'),
    ...(neverSaved && { apk_url: CURRENT_APK.url, apk_on: true }),
    release_note_en: savedNote(row.release_note_en, 'release_note_en'),
    release_note_bn: savedNote(row.release_note_bn, 'release_note_bn'),
    updated_at: row.updated_at ?? DEFAULT_APP_RELEASE_CONFIG.updated_at,
  };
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
  return data ? readAppRelease(data) : DEFAULT_APP_RELEASE_CONFIG;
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

  if (!client) return readAppRelease({ ...parsed, updated_at: new Date().toISOString() });

  const { data, error } = await (
    client.rpc as unknown as (
      fn: string,
      args: Record<string, unknown>
    ) => Promise<{ data: any; error: { message: string } | null }>
  )('update_app_release_config', {
    p_status: APP_STORES.some((store) => parsed[`${store}_on`]) ? 'public' : 'in_progress',
    p_version_label: parsed.version_label,
    p_android_url: parsed.android_url || null,
    p_ios_url: parsed.ios_url || null,
    p_apk_url: parsed.apk_url || null,
    p_release_note_en: parsed.release_note_en || null,
    p_release_note_bn: parsed.release_note_bn || null,
    p_android_on: parsed.android_on,
    p_ios_on: parsed.ios_on,
    p_apk_on: parsed.apk_on,
  });

  if (error) {
    throw new Error(`Failed to update app release config: ${error.message}`);
  }

  return readAppRelease(data ?? parsed);
}
