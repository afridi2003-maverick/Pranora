import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  DuplicateUserError,
  checkLocalDuplicates,
  findLocalUser,
  getLocalAuthDbPath,
  hashPassword,
  insertLocalUser,
  verifyPassword,
  writeJsonAtomic,
  type SanitizedLocalUser,
} from './local-auth-store.ts';

/**
 * Phone OTP sign up, phone + password login and sessions for local development,
 * used only while Supabase is not configured. An account exists only after its OTP is verified.
 */

export const OTP_TTL_MS = 5 * 60_000;
export const OTP_RESEND_MS = 60_000;
export const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_SENDS_PER_HOUR = 5;
const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60_000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60_000;

export type AuthFlowCode =
  | 'OTP_INVALID'
  | 'OTP_EXPIRED'
  | 'OTP_TOO_SOON'
  | 'TOO_MANY_ATTEMPTS'
  | 'NO_PENDING_SIGNUP'
  | 'INVALID_CREDENTIALS'
  | 'PHONE_NOT_VERIFIED';

export class AuthFlowError extends Error {
  public readonly code: AuthFlowCode;
  public readonly retryAfter?: number;

  constructor(code: AuthFlowCode, retryAfterMs?: number) {
    super(code);
    this.name = 'AuthFlowError';
    this.code = code;
    this.retryAfter = retryAfterMs === undefined ? undefined : Math.ceil(retryAfterMs / 1000);
  }
}

interface PendingSignup {
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  locale: 'bn' | 'en';
  otpHash: string;
  otpExpiresAt: number;
  otpAttempts: number;
}

interface FlowState {
  pending: Record<string, PendingSignup>;
  /** Send times per phone. Kept apart from pending, so signing up again cannot reset the limit. */
  sends: Record<string, number[]>;
  failures: Record<string, number[]>;
  sessions: Record<string, { userId: string; expiresAt: number }>;
}

const statePath = (dbPath: string) => `${dbPath}.flow.json`;

function readState(dbPath: string): FlowState {
  const empty: FlowState = { pending: {}, sends: {}, failures: {}, sessions: {} };
  try {
    return { ...empty, ...(JSON.parse(fs.readFileSync(statePath(dbPath), 'utf8')) as Partial<FlowState>) };
  } catch {
    return empty;
  }
}

const writeState = (dbPath: string, state: FlowState) => writeJsonAtomic(statePath(dbPath), state);
const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const recent = (times: number[] | undefined, windowMs: number, now: number) =>
  (times ?? []).filter((time) => now - time < windowMs);

/** Creates a fresh code on the pending sign up, enforcing the resend wait and the hourly limit. */
function issueOtp(state: FlowState, pending: Omit<PendingSignup, 'otpHash' | 'otpExpiresAt' | 'otpAttempts'>, now: number) {
  const sends = recent(state.sends[pending.phone], 60 * 60_000, now);
  const last = sends[sends.length - 1];
  if (last !== undefined && now - last < OTP_RESEND_MS) {
    throw new AuthFlowError('OTP_TOO_SOON', OTP_RESEND_MS - (now - last));
  }
  if (sends.length >= OTP_MAX_SENDS_PER_HOUR) {
    throw new AuthFlowError('TOO_MANY_ATTEMPTS', 60 * 60_000 - (now - sends[0]!));
  }
  const otp = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  state.sends[pending.phone] = [...sends, now];
  state.pending[pending.phone] = {
    ...pending,
    otpHash: hashPassword(otp),
    otpExpiresAt: now + OTP_TTL_MS,
    otpAttempts: 0,
  };
  return otp;
}

/** Holds the sign up until the phone is verified and returns the code to send. */
export function startLocalSignup(
  input: { fullName: string; phone: string; email: string; password: string; locale: 'bn' | 'en' },
  dbPath = getLocalAuthDbPath(),
  now = Date.now()
): string {
  const { phoneExists, emailExists } = checkLocalDuplicates(input.phone, input.email, dbPath);
  if (phoneExists || emailExists) throw new DuplicateUserError(phoneExists, emailExists);

  const state = readState(dbPath);
  const { password, ...details } = input;
  const otp = issueOtp(state, { ...details, passwordHash: hashPassword(password) }, now);
  writeState(dbPath, state);
  return otp;
}

/** Sends a new code. Returns null for a phone with no pending sign up, so callers need not reveal it. */
export function resendLocalOtp(phone: string, dbPath = getLocalAuthDbPath(), now = Date.now()): string | null {
  const state = readState(dbPath);
  const pending = state.pending[phone];
  if (!pending) return null;
  const otp = issueOtp(state, pending, now);
  writeState(dbPath, state);
  return otp;
}

/**
 * Checks the code and creates the account. The password must match the pending sign up too:
 * otherwise someone else could start a sign up for this phone and have its owner confirm their password.
 */
export function verifyLocalSignup(
  input: { phone: string; code: string; password: string },
  dbPath = getLocalAuthDbPath(),
  now = Date.now()
): SanitizedLocalUser {
  const state = readState(dbPath);
  const pending = state.pending[input.phone];
  if (!pending) throw new AuthFlowError('NO_PENDING_SIGNUP');
  if (now > pending.otpExpiresAt) throw new AuthFlowError('OTP_EXPIRED');
  if (pending.otpAttempts >= OTP_MAX_ATTEMPTS) throw new AuthFlowError('TOO_MANY_ATTEMPTS');

  if (!verifyPassword(input.code, pending.otpHash) || !verifyPassword(input.password, pending.passwordHash)) {
    pending.otpAttempts += 1;
    writeState(dbPath, state);
    throw new AuthFlowError('OTP_INVALID');
  }

  const user = insertLocalUser(pending, dbPath);
  delete state.pending[input.phone];
  delete state.sends[input.phone];
  writeState(dbPath, state);
  return user;
}

/** Only verified accounts can sign in. Right password on an unverified sign up reports PHONE_NOT_VERIFIED. */
export function loginLocalUser(
  phone: string,
  password: string,
  dbPath = getLocalAuthDbPath(),
  now = Date.now()
): SanitizedLocalUser {
  const state = readState(dbPath);
  const failures = recent(state.failures[phone], LOGIN_WINDOW_MS, now);
  if (failures.length >= LOGIN_MAX_FAILURES) {
    throw new AuthFlowError('TOO_MANY_ATTEMPTS', LOGIN_WINDOW_MS - (now - failures[0]!));
  }

  const account = findLocalUser((user) => user.phone === phone, dbPath);
  const hash = account?.passwordHash ?? state.pending[phone]?.passwordHash;
  if (!hash || !verifyPassword(password, hash)) {
    state.failures[phone] = [...failures, now];
    writeState(dbPath, state);
    throw new AuthFlowError('INVALID_CREDENTIALS');
  }
  if (!account) throw new AuthFlowError('PHONE_NOT_VERIFIED');

  delete state.failures[phone];
  writeState(dbPath, state);
  const { passwordHash: _hidden, ...user } = account;
  return user;
}

/** Returns the session token. Only its hash is stored. */
export function createLocalSession(userId: string, dbPath = getLocalAuthDbPath(), now = Date.now()): string {
  const state = readState(dbPath);
  for (const [key, session] of Object.entries(state.sessions)) {
    if (session.expiresAt <= now) delete state.sessions[key];
  }
  const token = crypto.randomBytes(32).toString('base64url');
  state.sessions[sha256(token)] = { userId, expiresAt: now + SESSION_TTL_MS };
  writeState(dbPath, state);
  return token;
}

export function getLocalSessionUser(
  token: string | undefined,
  dbPath = getLocalAuthDbPath(),
  now = Date.now()
): SanitizedLocalUser | null {
  if (!token) return null;
  const session = readState(dbPath).sessions[sha256(token)];
  if (!session || session.expiresAt <= now) return null;
  const account = findLocalUser((user) => user.id === session.userId, dbPath);
  if (!account) return null;
  const { passwordHash: _hidden, ...user } = account;
  return user;
}

export function deleteLocalSession(token: string | undefined, dbPath = getLocalAuthDbPath()): void {
  if (!token) return;
  const state = readState(dbPath);
  delete state.sessions[sha256(token)];
  writeState(dbPath, state);
}
