import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  builtInApkUrl,
  DEFAULT_APP_RELEASE_CONFIG,
  savedNote,
  writtenNote,
} from '../app-release.ts';

const early = new Date('2027-01-01T00:00:00Z');

test('the built-in APK is offered only until a link is saved or the file is gone', () => {
  assert.match(builtInApkUrl(DEFAULT_APP_RELEASE_CONFIG, early) ?? '', /\.apk$/);
  const saved = { ...DEFAULT_APP_RELEASE_CONFIG, apk_url: 'https://example.test/a.apk' };
  assert.equal(builtInApkUrl(saved, early), null);
  assert.equal(builtInApkUrl(DEFAULT_APP_RELEASE_CONFIG, new Date('2027-01-14T00:00:00Z')), null);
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
