import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageInMonths } from '../age.ts';

const noon = (day: string) => new Date(`${day}T12:00:00+06:00`);

test('a birthday starts a new month', () => {
  assert.equal(ageInMonths('2025-12-28', noon('2026-12-27')), 11);
  assert.equal(ageInMonths('2025-12-28', noon('2026-12-28')), 12);
  assert.equal(ageInMonths('2026-02-01', noon('2026-03-01')), 1);
});

test('the day is the one in Dhaka', () => {
  // Still the 27th in UTC
  assert.equal(ageInMonths('2025-12-28', new Date('2026-12-27T19:00:00Z')), 12);
});

test('a birth date in the future is not below zero', () => {
  assert.equal(ageInMonths('2027-05-01', noon('2026-12-28')), 0);
});
