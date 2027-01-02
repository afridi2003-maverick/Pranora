import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  appDownloads,
  CURRENT_APK,
  DEFAULT_APP_RELEASE_CONFIG,
  readAppRelease,
  savedNote,
  writtenNote,
} from '../app-release.ts';
import { appReleaseConfigSchema } from '../../../../validation/src/app-release.ts';

const early = new Date('2027-01-01T00:00:00Z');

const links = { android_url: 'https://a.test/1', ios_url: 'https://a.test/2', apk_url: 'https://a.test/3' };

test('each link is shown only while its own switch is on', () => {
  const config = readAppRelease({ ...links, android_on: true, ios_on: false, apk_on: true });
  assert.deepEqual(appDownloads(config, early), { android: links.android_url, ios: null, apk: links.apk_url });
  assert.equal(config.ios_url, links.ios_url, 'a link that is off stays saved');
});

test('the current APK is not offered once its file is gone', () => {
  assert.equal(appDownloads(DEFAULT_APP_RELEASE_CONFIG, early).apk, CURRENT_APK.url);
  assert.equal(appDownloads(DEFAULT_APP_RELEASE_CONFIG, new Date('2027-01-16T00:00:00Z')).apk, null);
});

test('a saved link to an earlier APK gives the current one, and its switch still counts', () => {
  const earlier =
    'https://expo.dev/artifacts/eas/a1sgcCOW4fm8n-WEzdQ3TtfklIYZTc-PWEBVDagllYQ.apk';
  const saved = { ...links, apk_url: earlier, android_on: false, ios_on: false };
  assert.equal(appDownloads(readAppRelease({ ...saved, apk_on: true }), early).apk, CURRENT_APK.url);
  assert.equal(appDownloads(readAppRelease({ ...saved, apk_on: false }), early).apk, null);
});

test('a database without the switches still works as before', () => {
  assert.equal(appDownloads(readAppRelease({ status: 'public', ...links }), early).ios, links.ios_url);
  assert.equal(appDownloads(readAppRelease({ status: 'in_progress', ...links }), early).apk, null);
  assert.equal(appDownloads(readAppRelease({ status: 'in_progress' }), early).apk, CURRENT_APK.url);
});

test('a switch cannot be on without a correct link', () => {
  const check = (change: object) => {
    const off = { version_label: 'v1', android_on: false, ios_on: false, apk_on: false };
    const result = appReleaseConfigSchema.safeParse({ ...off, ...change });
    return result.success ? 'ok' : `${result.error.issues[0].path[0]} ${result.error.issues[0].message}`;
  };
  assert.equal(check({}), 'ok');
  assert.equal(check({ ios_on: true, ios_url: null }), 'ios_url needs_link');
  assert.equal(check({ apk_url: 'http://a.test/app.apk' }), 'apk_url bad_link');
  assert.equal(check({ apk_on: true, apk_url: links.apk_url }), 'ok');
});

test('the form and the website show the same note', () => {
  for (const [locale, key] of [
    ['en', 'release_note_en'],
    ['bn', 'release_note_bn'],
  ] as const) {
    const file = new URL(`../../../../i18n/locales/${locale}/common.json`, import.meta.url);
    const website = JSON.parse(readFileSync(file, 'utf8')).getApp.apkText;
    assert.equal(DEFAULT_APP_RELEASE_CONFIG[key], website);
    assert.equal(writtenNote(DEFAULT_APP_RELEASE_CONFIG, key), null);
    assert.equal(writtenNote({ ...DEFAULT_APP_RELEASE_CONFIG, [key]: ' My note ' }, key), 'My note');
  }
  // What the database filled in by itself counts as nothing written
  const filledIn = 'Pranora mobile app for iOS and Android is currently in active beta testing.';
  assert.equal(savedNote(filledIn, 'release_note_en'), DEFAULT_APP_RELEASE_CONFIG.release_note_en);
  assert.equal(
    savedNote('Pranora mobile app update.', 'release_note_en'),
    DEFAULT_APP_RELEASE_CONFIG.release_note_en
  );
  assert.equal(savedNote(null, 'release_note_bn'), DEFAULT_APP_RELEASE_CONFIG.release_note_bn);
});
