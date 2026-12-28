import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { safeNextPath } from '../safeNextPath.ts';

const HOME = 'https://pranora.test';

describe('Where a sign in link may lead', () => {
  test('pages of this site are kept, with their search and hash', () => {
    for (const path of ['/bn/pets', '/en/shop?sort=price&next=//x', '/bn/clinics#map', '/bn/খোঁজ']) {
      assert.equal(safeNextPath(path, '/home'), path);
    }
  });

  test('no address can leave the site', () => {
    const crafted = [
      'https://evil.test',
      '//evil.test',
      '/\\evil.test',
      '\\\\evil.test',
      '/\t/evil.test',
      '/\n/evil.test',
      '/\r/evil.test',
      '\t//evil.test',
      ' //evil.test',
      'javascript:alert(1)',
      new URLSearchParams('next=/%09/evil.test').get('next')!,
    ];
    for (const next of crafted) {
      const path = safeNextPath(next, '/home');
      assert.equal(path, '/home', JSON.stringify(next));
      assert.equal(new URL(path, HOME).origin, HOME);
    }
  });

  test('without an address the fallback is used', () => {
    for (const next of ['', null, undefined]) assert.equal(safeNextPath(next, '/home'), '/home');
  });
});
