import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';
import { formatPetAge } from '../../packages/i18n/src/formatters.ts';

const on = (now: string) => mock.timers.enable({ apis: ['Date'], now: new Date(now) });

describe('The age of a pet', () => {
  afterEach(() => mock.timers.reset());

  test('a newborn is not a month old just because the month changed', () => {
    on('2026-12-01T06:00:00Z');
    assert.equal(formatPetAge('2026-11-30', 'en'), 'Less than 1 month');
    assert.equal(formatPetAge('2026-11-01', 'en'), '1 month');
  });

  test('a year counts on the birthday, not on the day before', () => {
    on('2026-12-28T06:00:00Z');
    assert.equal(formatPetAge('2025-12-28', 'en'), '1 year');
    assert.equal(formatPetAge('2025-12-29', 'en'), '11 months');
    assert.equal(formatPetAge('2024-09-28', 'bn'), '২ বছর ৩ মাস');
  });

  test('the birthday starts at midnight in Dhaka', () => {
    on('2026-12-27T18:00:00Z');
    assert.equal(formatPetAge('2025-12-28', 'en'), '1 year');
  });
});
