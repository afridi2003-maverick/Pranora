/** No database here: the requests that would be sent are answered and recorded by the test. */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { listPendingBusinesses, verifyProvider } from '../businesses.ts';

function recordingClient(type: string, failing = '') {
  const calls: Array<{ table: string; method: string; query: URLSearchParams; body: any }> = [];
  const client = createClient('https://example.test', 'not-a-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const table = url.pathname.split('/').pop()!;
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        calls.push({ table, method: init?.method ?? 'GET', query: url.searchParams, body });
        if (table === failing) return Response.json({ message: 'refused' }, { status: 403 });
        return Response.json(table === 'providers' && body ? { owner_user_id: 'owner-1', type } : []);
      },
    },
  });
  return { client: client as any, calls };
}

const decide = (action: 'approve' | 'reject') => ({ providerId: 'shop-1', adminId: 'admin-1', action });

test('Approving a shop opens it, its owner role and its waiting documents', async () => {
  const { client, calls } = recordingClient('pet_shop');
  await verifyProvider(client, decide('approve'));
  assert.deepEqual(calls.map((call) => [call.table, call.method]), [
    ['providers', 'PATCH'],
    ['user_roles', 'PATCH'],
    ['provider_documents', 'PATCH'],
  ]);
  const [shop, role, documents] = calls;
  assert.equal(shop!.query.get('id'), 'eq.shop-1');
  assert.equal(shop!.body.verification, 'verified');
  assert.equal(role!.query.get('user_id'), 'eq.owner-1');
  assert.equal(role!.query.get('role'), 'eq.provider');
  assert.equal(role!.query.get('status'), 'in.(draft,pending,rejected)', 'a suspended role stays closed');
  assert.equal(documents!.query.get('provider_id'), 'eq.shop-1');
});

test('A shelter opens the shelter role', async () => {
  const { client, calls } = recordingClient('shelter');
  await verifyProvider(client, decide('approve'));
  assert.equal(calls[1]!.query.get('role'), 'eq.shelter');
});

test('Rejecting a shop leaves the role of its owner alone', async () => {
  const { client, calls } = recordingClient('pet_shop');
  await verifyProvider(client, decide('reject'));
  assert.deepEqual(calls.map((call) => call.table), ['providers', 'provider_documents']);
  assert.equal(calls[0]!.body.verification, 'rejected');
});

test('A refused change is an error, not a success', async () => {
  for (const table of ['providers', 'user_roles', 'provider_documents']) {
    await assert.rejects(verifyProvider(recordingClient('pet_shop', table).client, decide('approve')));
  }
});

test('Only businesses that wait for review are listed', async () => {
  const { client, calls } = recordingClient('pet_shop');
  await listPendingBusinesses(client);
  assert.equal(calls[0]!.query.get('verification'), 'eq.pending');
});
