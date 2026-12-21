import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAvailableSlots,
  createBooking,
  cancelBooking,
  rescheduleBooking,
  updateBookingStatus,
  confirmBooking,
  rejectBooking,
  startConsultation,
  completeBooking,
  markNoShow,
  recordCashPayment,
  markBookingPaid,
} from '../index.ts';
import type { TypedSupabaseClient } from '../../client.ts';

function createMockRpcClient(response: { data: any; error: any }) {
  const calls: Array<{ fn: string; args: Record<string, any> }> = [];
  const client = {
    rpc: async (fn: string, args: Record<string, any>) => {
      calls.push({ fn, args });
      return response;
    },
  } as unknown as TypedSupabaseClient;
  return { client, calls };
}

test('APT-1a: calls available_slots RPC with correct arguments', async () => {
  const { client, calls } = createMockRpcClient({
    data: {
      mode: 'slot',
      date: '2026-11-20',
      locationId: '22222222-0000-0000-0000-000000000001',
      vetId: '33333333-0000-0000-0000-000000000001',
      slots: [
        {
          startsAt: '2026-11-20T03:00:00Z',
          endsAt: '2026-11-20T03:20:00Z',
          isAvailable: true,
          capacity: 1,
          remainingCapacity: 1,
        },
      ],
    },
    error: null,
  });

  const result = await getAvailableSlots(client, {
    locationId: '22222222-0000-0000-0000-000000000001',
    vetId: '33333333-0000-0000-0000-000000000001',
    date: '2026-11-20',
  });

  assert.deepEqual(calls[0], {
    fn: 'available_slots',
    args: {
      p_location_id: '22222222-0000-0000-0000-000000000001',
      p_vet_id: '33333333-0000-0000-0000-000000000001',
      p_date: '2026-11-20',
    },
  });
  assert.equal(result.mode, 'slot');
  assert.equal(result.slots?.[0]?.isAvailable, true);
});

test('APT-1a: calls create_booking RPC with correct arguments and handles result', async () => {
  const { client, calls } = createMockRpcClient({
    data: {
      bookingId: '55555555-0000-0000-0000-000000000001',
      code: 'PRN-ABC123',
      status: 'pending',
      serialNo: null,
      startsAt: '2026-11-20T03:00:00Z',
    },
    error: null,
  });

  const result = await createBooking(client, {
    locationId: '22222222-0000-0000-0000-000000000001',
    vetId: '33333333-0000-0000-0000-000000000001',
    providerServiceId: '44444444-0000-0000-0000-000000000001',
    type: 'slot',
    startsAt: '2026-11-20T03:00:00Z',
    attachments: [],
    paymentMethod: 'cash',
  });

  assert.deepEqual(calls[0], {
    fn: 'create_booking',
    args: {
      p_pet_id: null,
      p_location_id: '22222222-0000-0000-0000-000000000001',
      p_vet_id: '33333333-0000-0000-0000-000000000001',
      p_provider_service_id: '44444444-0000-0000-0000-000000000001',
      p_type: 'slot',
      p_starts_at: '2026-11-20T03:00:00Z',
      p_ends_at: null,
      p_serial_no: null,
      p_address_id: null,
      p_problem_note: null,
      p_attachments: [],
      p_payment_method: 'cash',
    },
  });
  assert.equal(result.code, 'PRN-ABC123');
  assert.equal(result.status, 'pending');
});

test('APT-1a: calls cancel_booking RPC with correct arguments', async () => {
  const { client, calls } = createMockRpcClient({
    data: { success: true, message: 'Booking cancelled successfully' },
    error: null,
  });

  const result = await cancelBooking(client, {
    bookingId: '55555555-0000-0000-0000-000000000001',
    reason: 'Pet is feeling better',
  });

  assert.deepEqual(calls[0], {
    fn: 'cancel_booking',
    args: {
      p_booking_id: '55555555-0000-0000-0000-000000000001',
      p_reason: 'Pet is feeling better',
    },
  });
  assert.equal(result.success, true);
});

test('APT-1a: calls reschedule_booking RPC with correct arguments', async () => {
  const { client, calls } = createMockRpcClient({
    data: { success: true, message: 'Booking rescheduled successfully' },
    error: null,
  });

  const result = await rescheduleBooking(client, {
    bookingId: '55555555-0000-0000-0000-000000000001',
    startsAt: '2026-11-21T03:00:00Z',
    reason: 'Schedule conflict',
  });

  assert.deepEqual(calls[0], {
    fn: 'reschedule_booking',
    args: {
      p_booking_id: '55555555-0000-0000-0000-000000000001',
      p_starts_at: '2026-11-21T03:00:00Z',
      p_ends_at: null,
      p_serial_no: null,
      p_reason: 'Schedule conflict',
    },
  });
  assert.equal(result.success, true);
});

test('APT-1a: throws an error when RPC returns an error', async () => {
  const { client } = createMockRpcClient({
    data: null,
    error: { message: 'Selected slot is no longer available' },
  });

  await assert.rejects(
    () =>
      createBooking(client, {
        locationId: '22222222-0000-0000-0000-000000000001',
        providerServiceId: '44444444-0000-0000-0000-000000000001',
        type: 'slot',
        startsAt: '2026-11-20T03:00:00Z',
        attachments: [],
        paymentMethod: 'cash',
      }),
    /Failed to create booking: Selected slot is no longer available/
  );
});

test('APT-2: updateBookingStatus and lifecycle helpers call update_booking_status RPC', async () => {
  const cases: Array<{
    fn: (client: TypedSupabaseClient) => Promise<{ success: boolean }>;
    expectedStatus: string;
    expectedReason: string | null;
  }> = [
    {
      fn: (c) => updateBookingStatus(c, { bookingId: 'bk-123', status: 'confirmed' }),
      expectedStatus: 'confirmed',
      expectedReason: null,
    },
    { fn: (c) => confirmBooking(c, 'bk-123'), expectedStatus: 'confirmed', expectedReason: null },
    {
      fn: (c) => rejectBooking(c, 'bk-123', 'Clinic is closed today'),
      expectedStatus: 'cancelled_by_provider',
      expectedReason: 'Clinic is closed today',
    },
    { fn: (c) => startConsultation(c, 'bk-123'), expectedStatus: 'in_progress', expectedReason: null },
    { fn: (c) => completeBooking(c, 'bk-123'), expectedStatus: 'completed', expectedReason: null },
    { fn: (c) => markNoShow(c, 'bk-123'), expectedStatus: 'no_show', expectedReason: null },
  ];

  for (const c of cases) {
    const { client, calls } = createMockRpcClient({
      data: { success: true, bookingId: 'bk-123', status: c.expectedStatus },
      error: null,
    });
    const res = await c.fn(client);
    assert.deepEqual(calls[0], {
      fn: 'update_booking_status',
      args: {
        p_booking_id: 'bk-123',
        p_status: c.expectedStatus,
        p_reason: c.expectedReason,
      },
    });
    assert.equal(res.success, true);
  }
});

test('PAY-1: recordCashPayment and markBookingPaid call record_cash_payment RPC', async () => {
  const { client: c1, calls: calls1 } = createMockRpcClient({
    data: { success: true, bookingId: 'bk-123', paymentStatus: 'paid', amount: 500 },
    error: null,
  });
  const r1 = await recordCashPayment(c1, { bookingId: 'bk-123', amount: 500 });
  assert.deepEqual(calls1[0], {
    fn: 'record_cash_payment',
    args: { p_booking_id: 'bk-123', p_amount: 500 },
  });
  assert.equal(r1.success, true);

  const { client: c2, calls: calls2 } = createMockRpcClient({
    data: { success: true, bookingId: 'bk-456', paymentStatus: 'paid' },
    error: null,
  });
  const r2 = await markBookingPaid(c2, 'bk-456', 450);
  assert.deepEqual(calls2[0], {
    fn: 'record_cash_payment',
    args: { p_booking_id: 'bk-456', p_amount: 450 },
  });
  assert.equal(r2.success, true);
});
