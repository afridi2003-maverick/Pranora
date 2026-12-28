/** Only the scheduler may start the reminder job, because it sends messages to people. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import { isServiceRoleToken } from '../../supabase/functions/send-reminders/caller.ts';

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (claims: unknown) => `${part({ alg: 'HS256' })}.${part(claims)}.signature`;

describe('Who may start the reminder job', () => {
  test('the service role may, also when its token needs the web alphabet', () => {
    assert.equal(isServiceRoleToken(token({ role: 'service_role' })), true);
    const claims = { role: 'service_role', note: '???>>>~~~' };
    assert.match(part(claims), /[-_]/);
    assert.equal(isServiceRoleToken(token(claims)), true);
  });

  test('visitors and signed-in people may not', () => {
    for (const claims of [{ role: 'anon' }, { role: 'authenticated' }, { user_role: 'service_role' }, {}, null]) {
      assert.equal(isServiceRoleToken(token(claims)), false, JSON.stringify(claims));
    }
  });

  test('broken tokens are refused without an error', () => {
    for (const broken of ['', 'service_role', 'a.b', 'a.b.c', 'a.%%%.c', 'a.b.c.d']) {
      assert.equal(isServiceRoleToken(broken), false, broken);
    }
  });

  test('Supabase checks the signature first, which this check depends on', () => {
    const config = fs.readFileSync(new URL('../../supabase/config.toml', import.meta.url), 'utf8');
    const section = config.split('[functions.send-reminders]')[1]?.split(/^\[/m)[0] ?? '';
    assert.match(section, /^\s*verify_jwt\s*=\s*true/m);
  });
});
