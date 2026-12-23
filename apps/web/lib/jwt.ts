export const SESSION_COOKIE_NAME = 'pranora_session';
export const DEFAULT_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionJwtPayload {
  sub: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  role: 'user' | 'admin';
  roles: string[];
  iat: number;
  exp: number;
}

export function getJwtSecret(): string {
  const secret =
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SMTP_PASS?.trim();

  if (secret) return secret;
  if (process.env.NODE_ENV !== 'production') {
    return 'pranora-local-dev-session-secret-change-in-prod';
  }
  throw new Error('AUTH_SESSION_SECRET must be set in production');
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signSessionJwt(
  claims: Omit<SessionJwtPayload, 'iat' | 'exp'>,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionJwtPayload = {
    ...claims,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };

  const enc = new TextEncoder();
  const headerB64 = toBase64Url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;

  const key = await importHmacKey(getJwtSecret());
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(signingInput));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));

  return `${signingInput}.${sigB64}`;
}

export async function verifySessionJwt(
  token: string | null | undefined
): Promise<SessionJwtPayload | null> {
  if (!token) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 3) return null;

  const headerB64 = parts[0];
  const payloadB64 = parts[1];
  const sigB64 = parts[2];
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const enc = new TextEncoder();
    const key = await importHmacKey(getJwtSecret());
    const sigBytes = fromBase64Url(sigB64);
    const sigBuffer = sigBytes.buffer.slice(
      sigBytes.byteOffset,
      sigBytes.byteOffset + sigBytes.byteLength
    ) as ArrayBuffer;
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBuffer,
      enc.encode(`${headerB64}.${payloadB64}`)
    );
    if (!valid) return null;

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(payloadJson) as SessionJwtPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}
