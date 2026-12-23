/**
 * CLI script to create or promote the first Pranora Admin account from env variables.
 * Never hardcodes credentials — requires SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD.
 *
 * Usage:
 *   SEED_ADMIN_EMAIL=pranora160@gmail.com SEED_ADMIN_PASSWORD=... pnpm seed:admin
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const bcrypt = require('../apps/web/node_modules/bcryptjs') as {
  hash(s: string, salt: number): Promise<string>;
};

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD?.trim();
  const fullName = process.env.SEED_ADMIN_NAME?.trim() || 'Pranora Admin';

  if (!email || !password) {
    console.error(
      'Error: Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD environment variables before running seed:admin.'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('Error: SEED_ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  const cwd = process.cwd();
  const rootDir = fs.existsSync(path.join(cwd, 'apps', 'web'))
    ? cwd
    : path.resolve(cwd, '..', '..');
  const storePath =
    process.env.PRANORA_AUTH_STORE_FILE?.trim() ||
    path.join(rootDir, '.pranora-data', 'store.json');

  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();

  let store: {
    nextAuditId: number;
    users: Array<Record<string, unknown>>;
    passwordResets: unknown[];
    content: unknown[];
    reports: unknown[];
    announcements: unknown[];
    settings: unknown[];
    auditLogs: Array<Record<string, unknown>>;
  } = {
    nextAuditId: 2,
    users: [],
    passwordResets: [],
    content: [],
    reports: [],
    announcements: [],
    settings: [],
    auditLogs: [],
  };

  if (fs.existsSync(storePath)) {
    store = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  } else {
    fs.mkdirSync(path.dirname(storePath), { recursive: true });
  }

  const existing = store.users.find((u) => u.email === email);
  if (existing) {
    existing.role = 'admin';
    existing.status = 'active';
    existing.passwordHash = passwordHash;
    existing.updatedAt = now;
    existing.extraRoles = [
      { role: 'owner', status: 'verified' },
      { role: 'admin', status: 'verified' },
    ];
    console.log(`Updated existing user "${email}" as verified admin.`);
  } else {
    const id = crypto.randomUUID();
    store.users.push({
      id,
      fullName,
      email,
      phone: null,
      passwordHash,
      emailVerified: true,
      role: 'admin',
      extraRoles: [
        { role: 'owner', status: 'verified' },
        { role: 'admin', status: 'verified' },
      ],
      status: 'active',
      suspendedReason: null,
      blockedAt: null,
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    });
    store.auditLogs.unshift({
      id: store.nextAuditId++,
      actor_id: id,
      actor_name: fullName,
      actor_phone: null,
      action: 'SEED_ADMIN_CREATE',
      table_name: 'profiles',
      record_id: id,
      old_data: null,
      new_data: { email, role: 'admin' },
      ip_address: '127.0.0.1',
      created_at: now,
    });
    console.log(`Seeded initial admin user "${email}" into ${storePath}`);
  }

  fs.writeFileSync(storePath, JSON.stringify(store, null, 2), 'utf8');
}

void main();
