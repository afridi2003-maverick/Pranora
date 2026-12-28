import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

/** Runs the real send-reminders function in Node, with a small in-memory database. */

type Row = Record<string, unknown>;

const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
const reminder = (id: string, petId: string, repeatDays: number | null = null) => ({
  id, pet_id: petId, owner_id: 'owner', type: 'vaccine', title: 'Rabies', remind_at: hourAgo,
  repeat_days: repeatDays, vaccination_id: null, is_done: false, last_sent_at: null as string | null,
});
const pets: Record<string, Row> = {
  milo: { name: 'Milo', deleted_at: null },
  tommy: { name: 'Tommy', deleted_at: hourAgo },
};
const reminders = [reminder('r-milo', 'milo'), reminder('r-tommy', 'tommy'), reminder('r-tommy-daily', 'tommy', 1)];
const notices: { p_data: Row }[] = [];

function from(table: string) {
  const checks: ((row: Row) => boolean)[] = [];
  let changes: Row | null = null;
  let withPet = false;
  const read = (row: Row, column: string) =>
    column.startsWith('pets.') ? (row.pets as Row)[column.slice(5)] : row[column];
  const query = {
    select(columns: string) { withPet = columns.includes('pets!inner('); return query; },
    update(row: Row) { changes = row; return query; },
    eq(column: string, value: unknown) { checks.push((row) => read(row, column) === value); return query; },
    is(column: string, value: unknown) { checks.push((row) => read(row, column) === value); return query; },
    lte(column: string, value: string) { checks.push((row) => String(read(row, column)) <= value); return query; },
    or: () => query, // the reminders here are never too late
    returns: () => query,
    single: async () => ({ data: { id: 'owner', phone: null, locale: 'bn', sms_opt_in: false }, error: null }),
    then(done: (result: { data: Row[]; error: null }) => void) {
      assert.equal(table, 'reminders');
      const found = reminders.filter((row) => {
        const full: Row = withPet ? { ...row, pets: pets[row.pet_id] } : row;
        return checks.every((check) => check(full));
      });
      if (changes) found.forEach((row) => Object.assign(row, changes));
      done({ data: found.map((row) => (withPet ? { ...row, pets: pets[row.pet_id] } : { ...row })), error: null });
    },
  };
  return query;
}

function rpc(name: string, args: { p_data: Row }) {
  if (name === 'notify') {
    notices.push(args);
    return Promise.resolve({ error: null });
  }
  return { returns: async () => ({ data: [], error: null }) };
}

test('send-reminders: a deleted pet gets no reminder, other pets still do', async () => {
  let handler!: (req: Request) => Promise<Response>;
  Object.assign(globalThis, {
    testDatabase: { from, rpc },
    Deno: {
      env: { get: (name: string) => (name === 'CRON_SECRET' ? undefined : 'test-key') },
      serve: (fn: typeof handler) => { handler = fn; },
    },
  });
  // Node cannot import from a web address, so the function gets the in-memory database instead
  const client = 'data:text/javascript,export const createClient = () => globalThis.testDatabase';
  const hooks = `export const resolve = (name, context, next) =>
    name.startsWith('https://esm.sh/@supabase/') ? { url: ${JSON.stringify(client)}, shortCircuit: true } : next(name, context);`;
  register(`data:text/javascript,${encodeURIComponent(hooks)}`);
  const functionPath = '../../supabase/functions/send-reminders/index.ts';
  await import(functionPath);

  const call = (token?: string) =>
    handler(new Request('http://localhost', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {} }));
  const keyFor = (claims: unknown) => `e30.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

  for (const token of [undefined, 'wrong', 'a.b.c', keyFor(null), keyFor({ role: 'anon' }), keyFor({ role: 'authenticated' })]) {
    assert.equal((await call(token)).status, 401, `refused: ${token}`);
  }
  assert.equal(notices.length, 0, 'a refused call sends nothing');

  assert.equal((await call(keyFor({ role: 'service_role' }))).status, 200);
  assert.equal((await call('test-key')).status, 200, 'the key given to functions still works');
  assert.deepEqual(notices.map((n) => [n.p_data.reminder_id, n.p_data.pet_name]), [['r-milo', 'Milo']]);
  assert.deepEqual(reminders.map((r) => r.is_done), [true, false, false], 'only the sent one is done');
  assert.equal(reminders[2]!.remind_at, hourAgo, 'the reminder of a deleted pet is left alone');
});
