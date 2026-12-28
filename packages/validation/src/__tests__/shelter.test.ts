import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { shelterOnboardingSchema } from '../shelter.ts';

const shelter = {
  name: 'Test Shelter',
  phone: '01712345678',
  address: 'House 1, Road 2, Dhaka',
  capacity: 20,
  supportedSpecies: ['dog'],
};
const wrongField = (change: object) =>
  shelterOnboardingSchema.safeParse({ ...shelter, ...change }).error?.issues[0]?.path[0];

describe('Shelter registration', () => {
  test('every animal the form offers is accepted', () => {
    const offered = ['dog', 'cat', 'bird', 'rabbit', 'cow', 'goat', 'poultry', 'other'];
    assert.equal(wrongField({ supportedSpecies: offered }), undefined);
    assert.equal(wrongField({ supportedSpecies: ['dragon'] }), 'supportedSpecies');
    assert.equal(wrongField({ supportedSpecies: [] }), 'supportedSpecies');
  });

  test('wrong details are named', () => {
    assert.equal(wrongField({ phone: '12345' }), 'phone');
    assert.equal(wrongField({ email: 'nobody' }), 'email');
    assert.equal(wrongField({ name: ' ab ' }), 'name');
    for (const capacity of [0, -5, 2.5, Number.NaN]) assert.equal(wrongField({ capacity }), 'capacity');
  });
});
