import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AcceptedRescue } from '../rescue.ts';
import { caseProgress } from '../rescueProgress.ts';

const offer = (status: NonNullable<AcceptedRescue['offer']>['status']) => ({
  status,
  decline_reason: null,
  created_at: '2027-01-02T10:00:00Z',
  responded_at: null,
  rescuer_name: null,
  rescuer_phone: null,
});

test('a case needs a rescuer until one says yes', () => {
  assert.equal(caseProgress({ status: 'under_review', offer: null }), 'no_rescuer');
  assert.equal(caseProgress({ status: 'assigned', offer: offer('offered') }), 'waiting');
  assert.equal(caseProgress({ status: 'under_review', offer: offer('declined') }), 'no_rescuer');
  assert.equal(caseProgress({ status: 'rescue_in_progress', offer: offer('accepted') }), 'accepted');
});

test('a closed case is over, whoever worked on it', () => {
  for (const status of ['closed', 'rejected', 'duplicate'] as const) {
    assert.equal(caseProgress({ status, offer: offer('accepted') }), 'finished');
  }
});
