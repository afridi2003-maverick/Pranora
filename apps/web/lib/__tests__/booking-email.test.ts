import assert from 'node:assert/strict';
import { afterEach, describe, mock, test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildBookingAcceptedEmail } from '../authEmailText.ts';
import { sendBookingAcceptedEmail, sendConsultAcceptedEmail } from '../bookingEmail.ts';

const smtp = { host: 'mail.example.test', port: 465, user: 'x', pass: 'x', from: 'Pranora <x@example.test>' };
const ROW = {
  code: 'PRN-TEST01',
  owner_id: 'owner-1',
  type: 'serial',
  starts_at: '2027-01-04T05:00:00Z',
  serial_no: 7,
  pet: { name: 'Rocky' },
  vet: { name_bn: 'ডা. পরীক্ষা', name_en: 'Dr. Test' },
  location: {
    name_bn: 'পরীক্ষার ক্লিনিক',
    name_en: 'Test Clinic',
    address_bn: 'রোড ২, মিরপুর',
    address_en: 'Road 2, Mirpur',
    phone: '01700001234',
  },
};

/** Plays the database: one booking, and the account of the pet owner. */
function database(row: object | null, email: string | null) {
  const query = {
    select: () => query,
    eq: () => query,
    single: async () => (row ? { data: row, error: null } : { data: null, error: new Error('no rows') }),
  };
  const getUserById = mock.fn(async (_id: string) => ({ data: { user: { email } }, error: null }));
  const admin = { from: () => query, auth: { admin: { getUserById } } } as unknown as SupabaseClient;
  return { admin, getUserById };
}

const sender = () =>
  mock.fn(async (_smtp: object, _mail: { to: string; subject: string; text: string; html?: string }) => {});

describe('Email about an accepted appointment', () => {
  afterEach(() => mock.restoreAll());

  test('tells the pet owner which clinic to come to, and when in Bangladesh', async () => {
    const send = sender();
    const { admin, getUserById } = database(ROW, 'owner@example.test');
    assert.equal(await sendBookingAcceptedEmail(admin, 'booking-1', { smtp, send }), 'sent');
    assert.equal(getUserById.mock.calls[0]!.arguments[0], 'owner-1');
    assert.equal(send.mock.callCount(), 1);
    const mail = send.mock.calls[0]!.arguments[1];
    assert.equal(mail.to, 'owner@example.test');
    for (const part of [
      'Test Clinic',
      'পরীক্ষার ক্লিনিক',
      'Road 2, Mirpur',
      'রোড ২, মিরপুর',
      '01700001234',
      'Dr. Test',
      '11:00',
      'Serial: 7',
      'Rocky',
      'PRN-TEST01',
    ]) {
      assert.ok(mail.text.includes(part), part);
      assert.ok(mail.html!.includes(part.replace('Serial: ', '')), part);
    }
  });

  test('a home visit does not send the owner to the clinic', async () => {
    const send = sender();
    const { admin } = database({ ...ROW, type: 'home_visit', serial_no: null }, 'owner@example.test');
    await sendBookingAcceptedEmail(admin, 'booking-1', { smtp, send });
    const { text } = send.mock.calls[0]!.arguments[1];
    assert.ok(text.includes('will come to your home'));
    assert.ok(!text.includes('Mirpur'));
  });

  test('never throws, and says why nothing was sent', async () => {
    mock.method(console, 'error', () => {});
    const send = mock.fn(async () => {
      throw new Error('mail server down');
    });
    const options = { smtp, send };
    assert.equal(await sendBookingAcceptedEmail(database(ROW, null).admin, 'b', options), 'no_address');
    assert.equal(send.mock.callCount(), 0);
    assert.equal(await sendBookingAcceptedEmail(database(ROW, 'a@example.test').admin, 'b', options), 'failed');
    assert.equal(await sendBookingAcceptedEmail(database(null, null).admin, 'b', options), 'failed');
  });

  test('an online one tells when it is, the fee and where to join', async () => {
    const send = sender();
    const { admin, getUserById } = database(
      {
        owner_user_id: 'owner-2',
        scheduled_at: '2027-01-04T13:20:00Z',
        fee_bdt: 500,
        pet: { name: 'Rocky' },
        vet: { name_bn: null, name_en: 'Dr. Test' },
      },
      'owner@example.test'
    );
    const url = 'https://example.test/bn/online-consult';
    assert.equal(await sendConsultAcceptedEmail(admin, 'consult-1', url, { smtp, send }), 'sent');
    assert.equal(getUserById.mock.calls[0]!.arguments[0], 'owner-2');
    const mail = send.mock.calls[0]!.arguments[1];
    for (const part of ['7:20', '৳500', 'Dr. Test', 'Rocky', url]) {
      assert.ok(mail.text.includes(part), part);
      assert.ok(mail.html!.includes(part), part);
    }
  });

  test('leaves out what is not known, and shows no HTML from a name', () => {
    const mail = buildBookingAcceptedEmail({
      code: 'PRN-TEST02',
      isHomeVisit: false,
      startsAt: null,
      serialNo: null,
      pet: '',
      doctor: '',
      clinic: '<b>Clinic</b>',
      address: '',
      phone: '',
    });
    assert.ok(!mail.html.includes('<b>Clinic'));
    assert.ok(!/Address|Phone|Serial|Time/.test(mail.text));
  });
});
