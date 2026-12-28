/** Rules that stop a wrong prescription or weekly schedule from being saved. */

import test from 'node:test';
import assert from 'node:assert';
import { toDhakaDate } from '../../apps/web/lib/booking.ts';
import { dhakaDay } from '../../packages/i18n/src/formatters.ts';
import { isEmptyMedicine, missingFromMedicine } from '../../packages/api/src/health/prescriptionRules.ts';
import { dayProblem } from '../../packages/api/src/booking/scheduleRules.ts';
import { VetProfileInputSchema } from '../../packages/validation/src/vet.ts';

test('Prescription: a started row needs a medicine and a dosage, an unused row nothing', () => {
  const empty = { medicine: ' ', dosage: '', frequency: '', duration_days: null, instructions: '' };
  assert.strictEqual(isEmptyMedicine(empty), true);
  assert.deepStrictEqual(missingFromMedicine(empty), { medicine: false, dosage: false });
  assert.deepStrictEqual(missingFromMedicine({ ...empty, medicine: 'Cefpet' }), {
    medicine: false,
    dosage: true,
  });
  assert.deepStrictEqual(missingFromMedicine({ ...empty, dosage: '1 tab' }), {
    medicine: true,
    dosage: false,
  });
  assert.deepStrictEqual(missingFromMedicine({ ...empty, duration_days: 7 }), {
    medicine: true,
    dosage: true,
  });
});

test('Schedule: an open day needs real hours, room for a visit and whole numbers', () => {
  const day = {
    weekday: 0,
    startTime: '09:00',
    endTime: '18:00:00',
    mode: 'slot' as const,
    slotMinutes: 20,
    capacity: 1,
  };
  assert.strictEqual(dayProblem(day), null);
  assert.strictEqual(dayProblem({ ...day, startTime: '' }), 'noTimes');
  assert.strictEqual(dayProblem({ ...day, endTime: '09:00' }), 'badTimes');
  assert.strictEqual(dayProblem({ ...day, endTime: '09:05' }), 'tooShort');
  assert.strictEqual(dayProblem({ ...day, endTime: '09:20' }), null);
  for (const capacity of [0, 11, 1.5, NaN]) {
    assert.strictEqual(dayProblem({ ...day, capacity }), 'badCapacity');
  }
  for (const maxSerials of [0, 201, null]) {
    assert.strictEqual(dayProblem({ ...day, mode: 'serial', maxSerials }), 'badSerials');
  }
  assert.strictEqual(dayProblem({ ...day, mode: 'serial', maxSerials: 200 }), null);
});

test('Dates: between midnight and 6 am the date is already the new day in Dhaka', () => {
  const night = new Date('2026-12-24T19:30:00Z');
  assert.strictEqual(toDhakaDate(night), '2026-12-25');
  assert.strictEqual(dhakaDay(0, night), '2026-12-25');
  assert.strictEqual(dhakaDay(1, night), '2026-12-26');
});

test('Doctor profile: online visits need a fee, and numbers stay within the database limits', () => {
  const profile = {
    full_name_bn: null,
    degrees: 'DVM',
    specialization: null,
    experience_years: null,
    consultation_fee: null,
    online_consult: false,
    photo_url: null,
  };
  const wrong = (change: object) =>
    VetProfileInputSchema.safeParse({ ...profile, ...change }).error?.issues.map((i) => i.path[0]) ?? [];
  assert.deepStrictEqual(wrong({}), []);
  assert.deepStrictEqual(wrong({ online_consult: true, consultation_fee: 500 }), []);
  assert.deepStrictEqual(wrong({ online_consult: true }), ['consultation_fee']);
  assert.deepStrictEqual(wrong({ online_consult: true, consultation_fee: 0 }), ['consultation_fee']);
  assert.deepStrictEqual(wrong({ consultation_fee: NaN }), ['consultation_fee']);
  assert.deepStrictEqual(wrong({ experience_years: 71 }), ['experience_years']);
  assert.deepStrictEqual(wrong({ photo_url: 'javascript:alert(1)' }), ['photo_url']);
});
