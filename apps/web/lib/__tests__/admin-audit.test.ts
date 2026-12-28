import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { hidePersonalData } from '../adminAudit.ts';

const HIDDEN = '•••';

describe('Personal details in the audit log', () => {
  test('the exact place of a rescue and the phone number of the reporter are hidden', () => {
    const report = {
      id: 'r1',
      status: 'open',
      contact_phone: '+8801700000000',
      location: '0101000020E6100000',
      lat: 23.7925,
      lng: 90.4078,
      last_seen_at: '2026-12-28T00:00:00Z',
    };
    assert.deepEqual(hidePersonalData(report), {
      ...report,
      contact_phone: HIDDEN,
      location: HIDDEN,
      lat: HIDDEN,
      lng: HIDDEN,
    });
  });

  test('numbers people can be reached or identified by are hidden', () => {
    for (const key of ['phone', 'whatsapp', 'email', 'licence_number', 'trade_license_no', 'account_details', 'push_token']) {
      assert.deepEqual(hidePersonalData({ [key]: 'x' }), { [key]: HIDDEN }, key);
    }
  });

  test('what an admin needs to understand a change stays readable', () => {
    const row = { role: 'vet', status: 'verified', platform: 'web', related_id: 'a', is_blocked: false, amount: 500 };
    assert.deepEqual(hidePersonalData(row), row);
  });

  test('details are hidden at any depth, and an empty value stays empty', () => {
    assert.deepEqual(hidePersonalData([{ data: { points: [{ lat: 1 }], phone: null } }]), [
      { data: { points: [{ lat: HIDDEN }], phone: null } },
    ]);
    assert.equal(hidePersonalData(null), null);
  });
});
