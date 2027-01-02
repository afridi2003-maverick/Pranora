import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RescueStatus } from '@pranora/types';
import type { RescueCaseFullDetails } from '../../features/rescue/caseDetailMockData.ts';
import { readNote, timelineEntries } from '../../features/rescue/timelineEntries.ts';

const update = (id: string, status: RescueStatus, minute: number, note: string | null = null) => ({
  id,
  case_id: 'case',
  author_id: 'someone',
  status,
  note,
  photos: [],
  created_at: `2027-01-02T10:${minute}:00Z`,
});
const rescueCase = (status: RescueStatus) =>
  ({ id: 'case', status, closed_at: '2027-01-02T12:00:00Z', updated_at: '2027-01-02T13:00:00Z' }) as RescueCaseFullDetails['rescueCase'];

test('a closed case ends with its closing, written down or not', () => {
  const working = update('a', 'rescue_in_progress', 10);
  const closing = update('b', 'closed', 20);
  const ids = (status: RescueStatus, updates: RescueCaseFullDetails['updates']) =>
    timelineEntries({ rescueCase: rescueCase(status), updates }).map((entry) => entry.id);

  assert.deepEqual(ids('closed', [working]), ['a', 'case-closed']);
  assert.deepEqual(ids('closed', [closing, working]), ['a', 'b'], 'never twice, and in order');
  assert.deepEqual(ids('rescue_in_progress', [working]), ['a']);
  const added = timelineEntries({ rescueCase: rescueCase('closed'), updates: [] })[0]!;
  assert.equal(added.created_at, '2027-01-02T12:00:00Z');
});

test("the database's own English is left out, a person's words stay", () => {
  const read = (status: RescueStatus, note: string | null) => readNote({ status, note });
  assert.deepEqual(read('closed', 'Case closed with outcome: sent_to_shelter. Doing well'), {
    kind: 'closed',
    text: 'Doing well',
  });
  assert.deepEqual(read('closed', 'Case closed with outcome: treated. '), { kind: 'closed', text: '' });
  assert.deepEqual(read('under_review', 'Rescuer declined assignment: Too far'), {
    kind: 'declined',
    text: 'Too far',
  });
  assert.equal(read('assigned', 'Offered assignment to rescuer').text, '');
  assert.equal(read('rescue_in_progress', 'On my way').text, 'On my way');
});
