import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AuthFlowError,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  SESSION_TTL_MS,
  createLocalSession,
  deleteLocalSession,
  getLocalSessionUser,
  loginLocalUser,
  resendLocalOtp,
  startLocalSignup,
  verifyLocalSignup,
} from '../local-auth-flow.ts';
import { DuplicateUserError } from '../local-auth-store.ts';

const phone = '+8801712345678';
const password = 'Password123';
const input = { fullName: 'Zimia Rahman', phone, email: 'zimia@example.com', password, locale: 'bn' as const };
const T = 1_800_000_000_000;

function withDb(run: (db: string) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pranora-flow-test-'));
  try {
    run(path.join(dir, 'users.json'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const fails = (code: string) => (err: unknown) => err instanceof AuthFlowError && err.code === code;
const wrong = (otp: string) => (otp === '000000' ? '111111' : '000000');

test('login is refused before sign up and before the phone is verified', () =>
  withDb((db) => {
    assert.throws(() => loginLocalUser(phone, password, db, T), fails('INVALID_CREDENTIALS'));
    const otp = startLocalSignup(input, db, T);
    assert.match(otp, /^\d{6}$/);
    assert.throws(() => loginLocalUser(phone, password, db, T), fails('PHONE_NOT_VERIFIED'));
    assert.throws(() => loginLocalUser(phone, 'Wrong12345', db, T), fails('INVALID_CREDENTIALS'));

    assert.equal(verifyLocalSignup({ phone, code: otp, password }, db, T).phone, phone);
    const user = loginLocalUser(phone, password, db, T);
    assert.equal(user.fullName, input.fullName);
    assert.equal('passwordHash' in user, false);
    assert.throws(() => loginLocalUser(phone, 'Wrong12345', db, T), fails('INVALID_CREDENTIALS'));
    assert.throws(() => startLocalSignup(input, db, T + OTP_RESEND_MS), DuplicateUserError);
  }));

test('codes expire, run out of attempts and are single use', () =>
  withDb((db) => {
    const first = startLocalSignup(input, db, T);
    assert.throws(() => verifyLocalSignup({ phone, code: first, password }, db, T + OTP_TTL_MS + 1), fails('OTP_EXPIRED'));

    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
      assert.throws(() => verifyLocalSignup({ phone, code: wrong(first), password }, db, T), fails('OTP_INVALID'));
    }
    assert.throws(() => verifyLocalSignup({ phone, code: first, password }, db, T), fails('TOO_MANY_ATTEMPTS'));

    const second = resendLocalOtp(phone, db, T + OTP_RESEND_MS)!;
    verifyLocalSignup({ phone, code: second, password }, db, T + OTP_RESEND_MS);
    assert.throws(() => verifyLocalSignup({ phone, code: second, password }, db, T + OTP_RESEND_MS), fails('NO_PENDING_SIGNUP'));
  }));

test('someone else restarting the sign up cannot get their password confirmed by the owner', () =>
  withDb((db) => {
    startLocalSignup(input, db, T);
    const later = T + OTP_RESEND_MS;
    const otp = startLocalSignup({ ...input, email: 'evil@example.com', password: 'Attacker123' }, db, later);
    assert.throws(() => verifyLocalSignup({ phone, code: otp, password }, db, later), fails('OTP_INVALID'));
  }));

test('sending is limited to one a minute and five an hour, also across new sign ups', () =>
  withDb((db) => {
    startLocalSignup(input, db, T);
    assert.throws(() => resendLocalOtp(phone, db, T + 1000), fails('OTP_TOO_SOON'));
    assert.throws(() => startLocalSignup(input, db, T + 1000), fails('OTP_TOO_SOON'));
    for (let i = 1; i < 5; i++) resendLocalOtp(phone, db, T + i * OTP_RESEND_MS);
    assert.throws(() => resendLocalOtp(phone, db, T + 5 * OTP_RESEND_MS), fails('TOO_MANY_ATTEMPTS'));
    assert.equal(resendLocalOtp('+8801812345678', db, T), null);
  }));

test('repeated wrong passwords lock login for a while', () =>
  withDb((db) => {
    verifyLocalSignup({ phone, code: startLocalSignup(input, db, T), password }, db, T);
    for (let i = 0; i < 5; i++) {
      assert.throws(() => loginLocalUser(phone, 'Wrong12345', db, T), fails('INVALID_CREDENTIALS'));
    }
    assert.throws(() => loginLocalUser(phone, password, db, T), fails('TOO_MANY_ATTEMPTS'));
    assert.equal(loginLocalUser(phone, password, db, T + 16 * 60_000).phone, phone);
  }));

test('sessions work until they expire or are signed out, and tokens are not stored in the clear', () =>
  withDb((db) => {
    const user = verifyLocalSignup({ phone, code: startLocalSignup(input, db, T), password }, db, T);
    const token = createLocalSession(user.id, db, T);
    assert.equal(getLocalSessionUser(token, db, T)?.id, user.id);
    assert.equal(getLocalSessionUser(token, db, T + SESSION_TTL_MS), null);
    assert.equal(getLocalSessionUser('nope', db, T), null);
    assert.equal(fs.readFileSync(`${db}.flow.json`, 'utf8').includes(token), false);
    deleteLocalSession(token, db);
    assert.equal(getLocalSessionUser(token, db, T), null);
  }));
