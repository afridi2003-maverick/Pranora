import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dhakaDaysUntil } from '../../packages/i18n/src/formatters.ts';

describe('How far away a reminder is', () => {
  const now = new Date('2026-12-28T10:00:00+06:00');

  test('tonight is today, and early tomorrow is tomorrow', () => {
    assert.equal(dhakaDaysUntil('2026-12-28T23:59:00+06:00', now), 0);
    assert.equal(dhakaDaysUntil('2026-12-29T00:01:00+06:00', now), 1);
    assert.equal(dhakaDaysUntil('2026-12-29T23:59:00+06:00', now), 1);
  });

  test('yesterday is past, and months do not matter', () => {
    assert.equal(dhakaDaysUntil('2026-12-27T23:00:00+06:00', now), -1);
    assert.equal(dhakaDaysUntil('2027-01-02T08:00:00+06:00', now), 5);
  });
});
