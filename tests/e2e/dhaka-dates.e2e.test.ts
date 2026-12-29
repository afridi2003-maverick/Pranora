import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { formatDate, formatDateTime, formatRelativeDate, formatShortDate, formatTime } from '../../packages/i18n/src/formatters.ts';

const ZONES = ['UTC', 'America/New_York', 'Asia/Dhaka', 'Pacific/Auckland'];
const before = process.env.TZ;

describe('Dates and times on every page', () => {
  after(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  test('a day without a time never moves to the day before or after', () => {
    for (const zone of ZONES) {
      process.env.TZ = zone;
      assert.equal(formatDate('2026-12-25', 'en'), 'Dec 25, 2026', zone);
      assert.equal(formatShortDate('2026-12-25', 'en'), '12/25/26', zone);
    }
  });

  test('a moment is shown as the clock in Dhaka shows it', () => {
    // 19:30 on the 24th in UTC is 01:30 on the 25th in Dhaka
    for (const zone of ZONES) {
      process.env.TZ = zone;
      assert.equal(formatDate('2026-12-24T19:30:00Z', 'en'), 'Dec 25, 2026', zone);
      assert.match(formatDateTime('2026-12-24T19:30:00Z', 'en'), /^Dec 25, 2026.*1:30\sAM$/, zone);
      assert.match(formatTime('2026-12-25T15:00:00+06:00', 'en'), /^3:00\sPM$/, zone);
    }
  });
});

test('relative times work without Intl.RelativeTimeFormat, as in the Android app', () => {
  const original = Object.getOwnPropertyDescriptor(Intl, 'RelativeTimeFormat')!;
  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);
  Object.defineProperty(Intl, 'RelativeTimeFormat', { ...original, value: undefined });
  try {
    assert.equal(formatRelativeDate(ago(5), 'bn'), 'এইমাত্র');
    assert.equal(formatRelativeDate(ago(150), 'bn'), '২ মিনিট আগে');
    assert.equal(formatRelativeDate(ago(3700), 'en'), '1 hour ago');
    assert.equal(formatRelativeDate(ago(3 * 86400 + 60), 'en'), '3 days ago');
  } finally {
    Object.defineProperty(Intl, 'RelativeTimeFormat', original);
  }
});
