import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CALL_PLACES, takeCallTurn } from '../callLine.ts';

/** Plays the database: always the same answer, and keeps what it was asked. */
function database(answer: { data?: unknown; error?: { code: string; message: string } }) {
  const asked: Array<Record<string, unknown>> = [];
  const client = {
    rpc: async (_name: string, args: Record<string, unknown>) => {
      asked.push(args);
      return { data: null, error: null, ...answer };
    },
  } as unknown as SupabaseClient;
  return { client, asked };
}

test('five people at a time, and only a starting call holds its place for the whole call', async () => {
  const { client, asked } = database({ data: 3 });
  assert.equal(await takeCallTurn(client, 'a', false), 3);
  await takeCallTurn(client, 'a', true);
  assert.equal(CALL_PLACES, 5);
  assert.deepEqual(
    asked.map((a) => [a.p_places, a.p_starts]),
    [
      [5, false],
      [5, true],
    ]
  );
  assert.ok(Number(asked[0]!.p_hold_seconds) <= 60);
  assert.ok(Number(asked[1]!.p_hold_seconds) > 300);
});

test('without the migration calls still work, but another database error stops them', async () => {
  const missing = database({ error: { code: 'PGRST202', message: 'no function' } });
  assert.equal(await takeCallTurn(missing.client, 'a', false), 0);
  const broken = database({ error: { code: '57014', message: 'timeout' } });
  await assert.rejects(takeCallTurn(broken.client, 'a', false), /timeout/);
});
