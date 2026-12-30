import assert from 'node:assert/strict';
import { test } from 'node:test';
import { builtInApkUrl, DEFAULT_APP_RELEASE_CONFIG } from '../app-release.ts';

const early = new Date('2027-01-01T00:00:00Z');

test('the built-in APK is offered only until a link is saved or the file is gone', () => {
  assert.match(builtInApkUrl(DEFAULT_APP_RELEASE_CONFIG, early) ?? '', /\.apk$/);
  const saved = { ...DEFAULT_APP_RELEASE_CONFIG, apk_url: 'https://example.test/a.apk' };
  assert.equal(builtInApkUrl(saved, early), null);
  assert.equal(builtInApkUrl(DEFAULT_APP_RELEASE_CONFIG, new Date('2027-01-13T00:00:00Z')), null);
});
