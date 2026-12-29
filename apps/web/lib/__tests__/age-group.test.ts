import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isInAgeGroup } from '../ageGroup.ts';

test('every known age is in one group', () => {
  const groupOf = (months: number) =>
    (['baby', 'young', 'adult'] as const).filter((group) => isInAgeGroup(months, group));
  assert.deepEqual([0, 5, 6, 23, 24, 120].map(groupOf), [
    ['baby'],
    ['baby'],
    ['young'],
    ['young'],
    ['adult'],
    ['adult'],
  ]);
});

test('an unknown age is only shown with all ages', () => {
  for (const months of [null, undefined]) {
    assert.equal(isInAgeGroup(months, 'all'), true);
    for (const group of ['baby', 'young', 'adult'] as const) assert.equal(isInAgeGroup(months, group), false);
  }
});
