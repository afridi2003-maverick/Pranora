import assert from 'node:assert/strict';
import fs from 'node:fs';
import { afterEach, describe, mock, test } from 'node:test';
import { authErrorMessage, authLimitMessage } from '../authErrors.ts';

const errors = (locale: string): Record<string, string> =>
  JSON.parse(
    fs.readFileSync(new URL(`../../../../packages/i18n/locales/${locale}/auth.json`, import.meta.url), 'utf8')
  ).errors;
const key = (name: string) => name;

describe('Sign in error messages', () => {
  afterEach(() => mock.restoreAll());

  test('every message exists in Bangla and English', () => {
    const source = fs.readFileSync(new URL('../authErrors.ts', import.meta.url), 'utf8');
    const names = new Set([...source.matchAll(/^ {2}\w+: '(\w+)',$/gm)].map((match) => match[1]!).concat('failed'));
    assert.ok(names.size > 5);
    for (const locale of ['bn', 'en']) {
      for (const name of names) assert.ok(errors(locale)[name], `${locale} ${name}`);
    }
  });

  test('an unknown code gives the general message, not the wording of the service', () => {
    for (const code of ['something_new', '', null, undefined]) {
      assert.equal(authErrorMessage(key, code), 'auth:errors.failed');
    }
    assert.equal(authErrorMessage(key, 'invalid_credentials'), 'auth:errors.badLogin');
  });

  test('only a real limit stops a sign in', async () => {
    let status = 429;
    mock.method(globalThis, 'fetch', async () => new Response('{}', { status }));
    assert.equal(await authLimitMessage(key, 'a@example.test'), 'auth:errors.rateLimited');
    for (status of [200, 500]) assert.equal(await authLimitMessage(key, 'a@example.test'), null);
  });
});
