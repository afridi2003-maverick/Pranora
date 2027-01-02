import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caseProgress } from '../rescueProgress.ts';

const rescuer = { name: null, phone: null, accepted_at: null };

test('a case waits until one rescuer says yes', () => {
  assert.equal(caseProgress({ status: 'under_review', rescuer: null, waiting: 0 }), 'no_rescuer');
  assert.equal(caseProgress({ status: 'assigned', rescuer: null, waiting: 2 }), 'waiting');
  assert.equal(caseProgress({ status: 'rescue_in_progress', rescuer, waiting: 0 }), 'accepted');
});

test('a closed case is over, whoever worked on it', () => {
  for (const status of ['closed', 'rejected', 'duplicate'] as const) {
    assert.equal(caseProgress({ status, rescuer, waiting: 0 }), 'finished');
  }
});
