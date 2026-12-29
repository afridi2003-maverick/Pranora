/** The admin screens of the app keep their own copy of these lists. They must match the website's. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as app from '../../apps/mobile/lib/adminLists.ts';
import * as audit from '../../apps/web/lib/adminAudit.ts';
import * as roles from '../../apps/web/lib/adminRoles.ts';

test('the app and the website offer the same roles, states and audit filters', () => {
  assert.deepEqual(app.USER_ROLES, roles.USER_ROLES);
  assert.deepEqual(app.ADMIN_ROLES, roles.ADMIN_ROLES);
  assert.deepEqual(app.ACCOUNT_STATUSES, roles.ACCOUNT_STATUSES);
  assert.deepEqual(app.AUDIT_ACTIONS, audit.AUDIT_ACTIONS);
  assert.deepEqual(app.AUDIT_TABLES, audit.AUDIT_TABLES);
});

test('an announcement can go to the same people from both', () => {
  // Read as text, because this file imports others without their extension
  const file = fs.readFileSync(
    new URL('../../apps/web/lib/announcementAudience.ts', import.meta.url),
    'utf8'
  );
  const list = /AUDIENCE_ROLES = \[([^\]]*)\]/.exec(file)?.[1] ?? '';
  assert.deepEqual(
    [...app.AUDIENCE_ROLES],
    [...list.matchAll(/'(\w+)'/g)].map((m) => m[1])
  );
});
