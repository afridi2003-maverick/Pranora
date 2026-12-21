import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  hashPassword,
  verifyPassword,
  createLocalUser,
  checkLocalDuplicates,
  DuplicateUserError,
} from '../local-auth-store.ts';

function makeTempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pranora-auth-test-'));
  return path.join(dir, 'users.json');
}

test('hashPassword uses scrypt with unique random salts and verifies accurately', () => {
  const h1 = hashPassword('SecurePass123');
  const h2 = hashPassword('SecurePass123');

  assert.ok(h1.startsWith('scrypt$'));
  assert.notEqual(h1, h2, 'Each password hash must use a unique random salt');
  assert.equal(h1.includes('SecurePass123'), false, 'Plaintext must never appear in hash');
  assert.equal(verifyPassword('SecurePass123', h1), true);
  assert.equal(verifyPassword('WrongPass123', h1), false);
});

test('createLocalUser persists hashed password and blocks duplicate phone/email', () => {
  const dbPath = makeTempDbPath();
  try {
    const created = createLocalUser(
      {
        fullName: 'Zimia Rahman',
        phone: '+8801712345678',
        email: 'Zimia@Example.com',
        password: 'Password123',
        locale: 'bn',
      },
      dbPath
    );

    assert.equal(created.phone, '+8801712345678');
    assert.equal(created.email, 'zimia@example.com');
    assert.equal(created.role, 'owner');
    assert.equal('passwordHash' in created, false, 'Sanitized user must not expose passwordHash');

    // Verify stored hash on disk is scrypt-hashed
    const stored = JSON.parse(fs.readFileSync(dbPath, 'utf8')) as Array<{ passwordHash: string }>;
    assert.equal(stored.length, 1);
    assert.ok(stored[0]!.passwordHash.startsWith('scrypt$'));
    assert.equal(verifyPassword('Password123', stored[0]!.passwordHash), true);

    // Duplicate phone
    assert.throws(
      () =>
        createLocalUser(
          {
            fullName: 'Other User',
            phone: '+8801712345678',
            email: 'other@example.com',
            password: 'Password123',
            locale: 'en',
          },
          dbPath
        ),
      (err: unknown) => err instanceof DuplicateUserError && err.code === 'DUPLICATE_PHONE'
    );

    // Duplicate email (case-insensitive)
    assert.throws(
      () =>
        createLocalUser(
          {
            fullName: 'Other User',
            phone: '+8801812345678',
            email: 'ZIMIA@example.COM',
            password: 'Password123',
            locale: 'en',
          },
          dbPath
        ),
      (err: unknown) => err instanceof DuplicateUserError && err.code === 'DUPLICATE_EMAIL'
    );

    // Duplicate both
    assert.throws(
      () =>
        createLocalUser(
          {
            fullName: 'Other User',
            phone: '+8801712345678',
            email: 'zimia@example.com',
            password: 'Password123',
            locale: 'en',
          },
          dbPath
        ),
      (err: unknown) => err instanceof DuplicateUserError && err.code === 'DUPLICATE_BOTH'
    );

    assert.deepEqual(checkLocalDuplicates('+8801712345678', 'fresh@example.com', dbPath), {
      phoneExists: true,
      emailExists: false,
    });
  } finally {
    fs.rmSync(path.dirname(dbPath), { recursive: true, force: true });
  }
});
