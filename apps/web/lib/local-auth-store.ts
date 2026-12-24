import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface StoredLocalUser {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  passwordHash: string;
  locale: 'bn' | 'en';
  role: 'owner';
  createdAt: string;
}

export interface SanitizedLocalUser {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  locale: 'bn' | 'en';
  role: 'owner';
  createdAt: string;
}

export type DuplicateUserCode = 'DUPLICATE_PHONE' | 'DUPLICATE_EMAIL' | 'DUPLICATE_BOTH';

export class DuplicateUserError extends Error {
  public readonly code: DuplicateUserCode;
  public readonly phoneExists: boolean;
  public readonly emailExists: boolean;

  constructor(phoneExists: boolean, emailExists: boolean) {
    const code: DuplicateUserCode =
      phoneExists && emailExists
        ? 'DUPLICATE_BOTH'
        : phoneExists
        ? 'DUPLICATE_PHONE'
        : 'DUPLICATE_EMAIL';
    const message =
      code === 'DUPLICATE_BOTH'
        ? 'Both phone number and email address are already registered.'
        : code === 'DUPLICATE_PHONE'
        ? 'This phone number is already registered.'
        : 'This email address is already registered.';
    super(message);
    this.name = 'DuplicateUserError';
    this.code = code;
    this.phoneExists = phoneExists;
    this.emailExists = emailExists;
  }
}

const SCRYPT_KEY_LEN = 64;
const SCRYPT_SALT_BYTES = 16;

/**
 * Resolves the path to the local dev JSON user store.
 * Stored in the OS temp directory (outside the git repo) unless overridden via PRANORA_LOCAL_AUTH_DB.
 */
export function getLocalAuthDbPath(): string {
  return process.env.PRANORA_LOCAL_AUTH_DB || path.join(os.tmpdir(), 'pranora-local-auth-users.json');
}

/**
 * Hashes a plaintext password using Node.js scrypt with a random 16-byte salt.
 * Format: scrypt$<saltHex>$<hashHex>
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(SCRYPT_SALT_BYTES).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEY_LEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using timing-safe comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const salt = parts[1];
  const expectedHex = parts[2];
  if (!salt || !expectedHex) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function readUsers(dbPath: string): StoredLocalUser[] {
  if (!fs.existsSync(dbPath)) {
    return [];
  }
  const raw = fs.readFileSync(dbPath, 'utf8').trim();
  if (!raw) {
    return [];
  }
  const parsed = JSON.parse(raw) as unknown;
  return Array.isArray(parsed) ? (parsed as StoredLocalUser[]) : [];
}

export function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export function checkLocalDuplicates(
  phone: string,
  email: string,
  dbPath = getLocalAuthDbPath()
): { phoneExists: boolean; emailExists: boolean } {
  const users = readUsers(dbPath);
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone.trim();
  return {
    phoneExists: users.some((u) => u.phone === normalizedPhone),
    emailExists: users.some((u) => u.email.toLowerCase() === normalizedEmail),
  };
}

export function createLocalUser(
  input: {
    fullName: string;
    phone: string;
    email: string;
    password: string;
    locale: 'bn' | 'en';
  },
  dbPath = getLocalAuthDbPath()
): SanitizedLocalUser {
  const { password, ...details } = input;
  return insertLocalUser({ ...details, passwordHash: hashPassword(password) }, dbPath);
}

export function findLocalUser(
  match: (user: StoredLocalUser) => boolean,
  dbPath = getLocalAuthDbPath()
): StoredLocalUser | undefined {
  return readUsers(dbPath).find(match);
}

/** Stores an account whose password is already hashed. */
export function insertLocalUser(
  input: {
    fullName: string;
    phone: string;
    email: string;
    passwordHash: string;
    locale: 'bn' | 'en';
  },
  dbPath = getLocalAuthDbPath()
): SanitizedLocalUser {
  const normalizedPhone = input.phone.trim();
  const normalizedEmail = input.email.trim().toLowerCase();
  const users = readUsers(dbPath);

  const phoneExists = users.some((u) => u.phone === normalizedPhone);
  const emailExists = users.some((u) => u.email.toLowerCase() === normalizedEmail);
  if (phoneExists || emailExists) {
    throw new DuplicateUserError(phoneExists, emailExists);
  }

  const newUser: StoredLocalUser = {
    id: crypto.randomUUID(),
    fullName: input.fullName.trim(),
    phone: normalizedPhone,
    email: normalizedEmail,
    passwordHash: input.passwordHash,
    locale: input.locale,
    role: 'owner',
    createdAt: new Date().toISOString(),
  };

  users.push(newUser);
  writeJsonAtomic(dbPath, users);

  return {
    id: newUser.id,
    fullName: newUser.fullName,
    phone: newUser.phone,
    email: newUser.email,
    locale: newUser.locale,
    role: newUser.role,
    createdAt: newUser.createdAt,
  };
}
