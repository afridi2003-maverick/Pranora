import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { dhakaDaysUntil, readDhakaTime } from '../../packages/i18n/src/formatters.ts';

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

describe('Times people type', () => {
  test('a time is Dhaka time, also in Bangla digits', () => {
    for (const typed of ['2026-12-25T18:30', '২০২৬-১২-২৫T১৮:৩০']) {
      assert.equal(readDhakaTime(typed)?.toISOString(), '2026-12-25T12:30:00.000Z', typed);
    }
    assert.equal(readDhakaTime('2026-12-25T8:05')?.toISOString(), '2026-12-25T02:05:00.000Z');
  });

  test('a moment that does not exist is refused', () => {
    for (const typed of ['', 'T', '2026-12-25T', '2026-02-31T10:00', '2026-12-25T24:00', '2026-12-25T10:75', '25-12-2026T10:00']) {
      assert.equal(readDhakaTime(typed), null, typed);
    }
  });
});
