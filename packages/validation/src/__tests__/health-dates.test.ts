import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { AddVaccinationSchema, RecordVaccinationSchema, digitalPrescriptionSchema } from '../health.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const IMPOSSIBLE = ['2026-02-31', '2026-13-01', '2026-00-10', '2027-02-29', '31-12-2026', ''];

describe('Dates in the health record', () => {
  test('a date that is not on the calendar is refused in the form', () => {
    for (const given_date of IMPOSSIBLE) {
      const result = RecordVaccinationSchema.safeParse({ id: ID, given_date });
      assert.equal(result.error?.issues[0]?.message, 'health:validation.invalid_date', given_date);
    }
    assert.equal(RecordVaccinationSchema.safeParse({ id: ID, given_date: '2028-02-29' }).success, true);
  });

  test('a vaccine needs the day it was given or the day it is due', () => {
    const vaccine = { pet_id: ID, name: 'Rabies' };
    assert.equal(AddVaccinationSchema.safeParse(vaccine).success, false);
    assert.equal(AddVaccinationSchema.safeParse({ ...vaccine, due_date: '2026-12-31' }).success, true);
    assert.equal(AddVaccinationSchema.safeParse({ ...vaccine, due_date: '2026-02-31' }).success, false);
  });

  test('a prescription needs a diagnosis, a medicine and a real follow up day', () => {
    const prescription = {
      petId: ID,
      vetId: ID,
      visitDate: '2026-12-28',
      diagnosis: 'Fever',
      medicines: [{ medicine: 'Test medicine' }],
    };
    assert.equal(digitalPrescriptionSchema.safeParse(prescription).success, true);
    for (const change of [{ medicines: [] }, { diagnosis: '' }, { followUpDate: '2026-02-30' }, { temperatureC: 60 }]) {
      assert.equal(digitalPrescriptionSchema.safeParse({ ...prescription, ...change }).success, false, JSON.stringify(change));
    }
  });
});
