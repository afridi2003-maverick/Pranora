import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { formatDateTime, formatDay, formatTime, toDhakaDate } from '../booking.ts';

// 19:30 on the 24th in London is 01:30 on the 25th in Dhaka
const LATE = '2026-12-24T19:30:00Z';

describe('Booking times', () => {
  test('dates and times are those of Dhaka, wherever the visitor is', () => {
    const before = process.env.TZ;
    try {
      for (const zone of ['UTC', 'America/New_York', 'Asia/Dhaka', 'Pacific/Auckland']) {
        process.env.TZ = zone;
        assert.equal(toDhakaDate(new Date(LATE)), '2026-12-25', zone);
        assert.match(formatDay(LATE, false), /^25 Dec/, zone);
        assert.match(formatTime(LATE, false), /^01:30\sAM$/, zone);
        assert.match(formatDateTime(LATE, false), /25 Dec 2026.*01:30/, zone);
      }
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  test('Bangla pages use Bangla digits', () => {
    assert.match(formatDay(LATE, true), /২৫/);
    assert.match(formatTime(LATE, true), /৩০/);
  });

  test('a missing time is a dash, not an invalid date', () => {
    for (const iso of [null, undefined, '']) assert.equal(formatDateTime(iso, false), '—');
  });
});
