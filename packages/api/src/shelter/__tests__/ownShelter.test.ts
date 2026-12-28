import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { canRegisterShelter, pickShelter } from '../ownShelter.ts';

const shelter = (id: string, verification: string) => ({ id, verification });

describe('The shelter of an account', () => {
  test('an approved shelter wins over a newer request, otherwise the newest is used', () => {
    assert.equal(pickShelter([shelter('new', 'pending'), shelter('old', 'verified')])?.id, 'old');
    assert.equal(pickShelter([shelter('new', 'pending'), shelter('old', 'rejected')])?.id, 'new');
    assert.equal(pickShelter([]), null);
  });

  test('only a refused shelter can be sent in again', () => {
    assert.equal(canRegisterShelter(null), true);
    assert.equal(canRegisterShelter(shelter('a', 'rejected')), true);
    for (const status of ['draft', 'pending', 'verified', 'suspended']) {
      assert.equal(canRegisterShelter(shelter('a', status)), false, status);
    }
  });
});
