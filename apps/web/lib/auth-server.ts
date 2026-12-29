import { NextResponse } from 'next/server';
import {
  createSupabaseClient,
  resolvePublicSupabaseConfig,
  type AuthApiCode,
  type AuthApiResponse,
  type TypedSupabaseClient,
} from '@pranora/api';
import { getClientIp, getSupabaseAdminClient } from './adminAuth';
import { takeRequestSlot } from './rateLimit';
import { AuthFlowError, OTP_RESEND_MS, SESSION_TTL_MS } from './local-auth-flow';
import type { SanitizedLocalUser } from './local-auth-store';

type Lang = 'bn' | 'en';

export const SESSION_COOKIE = 'pranora_session';
const RESEND_SECONDS = OTP_RESEND_MS / 1000;

const MESSAGES: Record<AuthApiCode, Record<Lang, string>> = {
  VALIDATION_ERROR: { bn: 'তথ্যগুলো সঠিকভাবে পূরণ করুন।', en: 'Please check the form fields.' },
  // Never says which of the two is taken, so this cannot be used to look people up
  DUPLICATE_ACCOUNT: {
    bn: 'এই তথ্য দিয়ে অ্যাকাউন্ট খোলা যায়নি। আগে অ্যাকাউন্ট খুলে থাকলে লগইন করুন।',
    en: 'We could not create an account with these details. If you already have one, sign in instead.',
  },
  ACCOUNT_BLOCKED: {
    bn: 'এই অ্যাকাউন্টটি বন্ধ আছে। সাপোর্টে যোগাযোগ করুন।',
    en: 'This account is blocked. Please contact support.',
  },
  SIGNUPS_CLOSED: { bn: 'এখন নতুন অ্যাকাউন্ট খোলা বন্ধ আছে।', en: 'New accounts are closed right now.' },
  INVALID_CREDENTIALS: {
    bn: 'মোবাইল নম্বর বা পাসওয়ার্ড মেলেনি। অ্যাকাউন্ট না থাকলে আগে সাইন আপ করুন।',
    en: 'Phone number or password is incorrect. If you have no account, sign up first.',
  },
  PHONE_NOT_VERIFIED: {
    bn: 'আপনার অ্যাকাউন্ট এখনো যাচাই হয়নি। ইমেইলে পাঠানো কোডটি দিন।',
    en: 'Your account is not verified yet. Enter the code we emailed you.',
  },
  OTP_INVALID: { bn: 'OTP কোড সঠিক নয়।', en: 'That OTP code is not correct.' },
  OTP_EXPIRED: { bn: 'OTP কোডের মেয়াদ শেষ। নতুন কোড নিন।', en: 'This OTP code has expired. Request a new one.' },
  OTP_TOO_SOON: { bn: 'একটু অপেক্ষা করে আবার কোড পাঠান।', en: 'Please wait a moment before requesting another code.' },
  TOO_MANY_ATTEMPTS: {
    bn: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    en: 'Too many attempts. Please try again later.',
  },
  NO_PENDING_SIGNUP: { bn: 'সাইন আপের তথ্য পাওয়া যায়নি। আবার সাইন আপ করুন।', en: 'Sign up not found. Please sign up again.' },
  NOT_CONFIGURED: {
    bn: 'এই মুহূর্তে ইমেইল পাঠানো যাচ্ছে না। পরে আবার চেষ্টা করুন।',
    en: 'We cannot send email right now. Please try again later.',
  },
  SERVER_ERROR: { bn: 'সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।', en: 'Something went wrong. Please try again.' },
};

const STATUS: Partial<Record<AuthApiCode, number>> = {
  VALIDATION_ERROR: 400,
  OTP_INVALID: 400,
  OTP_EXPIRED: 400,
  NO_PENDING_SIGNUP: 400,
  INVALID_CREDENTIALS: 401,
  PHONE_NOT_VERIFIED: 403,
  DUPLICATE_ACCOUNT: 409,
  ACCOUNT_BLOCKED: 403,
  SIGNUPS_CLOSED: 403,
  OTP_TOO_SOON: 429,
  TOO_MANY_ATTEMPTS: 429,
  NOT_CONFIGURED: 503,
};

/** The Expo web preview runs on another localhost port. Native apps need no CORS, and production allows none. */
export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  if (process.env.NODE_ENV === 'production' || !origin || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return {};
  }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    Vary: 'Origin',
  };
}

export const preflight = (request: Request) => new NextResponse(null, { status: 204, headers: corsHeaders(request) });

export const reply = (request: Request, body: AuthApiResponse, status = 200) =>
  NextResponse.json(body, { status, headers: corsHeaders(request) });

export function fail(request: Request, code: AuthApiCode, lang: Lang, extra: Partial<AuthApiResponse> = {}) {
  return reply(request, { success: false, code, error: MESSAGES[code][lang], ...extra }, STATUS[code] ?? 500);
}

/** Refuses callers that try too often. The phone limit includes the address, so nobody can lock another person out. */
export async function limited(request: Request, phone: string, lang: Lang): Promise<NextResponse | null> {
  const ip = getClientIp(request) ?? 'unknown';
  const waits = await Promise.all([
    takeRequestSlot('auth-ip', ip, 60, 60),
    takeRequestSlot('auth-id', `${ip}|${phone}`, 8, 60),
  ]);
  const retryAfter = Math.max(...waits);
  return retryAfter > 0 ? fail(request, 'TOO_MANY_ATTEMPTS', lang, { retryAfter }) : null;
}

/** Client with the service key, or null when the server has none. */
export function serviceSupabase() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key || key === 'placeholder' || key.includes('dummy_service_role_key')) return null;
  return getSupabaseAdminClient();
}

interface Schema<T> {
  safeParse(
    input: unknown
  ): { success: true; data: T } | { success: false; error: { issues: Array<{ path: (string | number)[]; message: string }> } };
}

/** Parses the JSON body and runs the handler, turning known errors into localized responses. */
export async function handleAuth<T>(
  request: Request,
  schema: Schema<T>,
  handler: (input: T, lang: Lang, mobile: boolean) => Promise<NextResponse>,
  onInvalid?: (issues: Array<{ path: (string | number)[]; message: string }>, lang: Lang) => Partial<AuthApiResponse>
): Promise<NextResponse> {
  const body = (await request.json().catch(() => null)) as { locale?: unknown; client?: unknown } | null;
  const lang: Lang = body?.locale === 'en' ? 'en' : 'bn';
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return fail(request, 'VALIDATION_ERROR', lang, onInvalid?.(parsed.error.issues, lang));
  }
  try {
    return await handler(parsed.data, lang, body?.client === 'mobile');
  } catch (err) {
    if (err instanceof AuthFlowError) return fail(request, err.code, lang, { retryAfter: err.retryAfter });
    console.error('[auth]', err);
    return fail(request, 'SERVER_ERROR', lang);
  }
}

/** Supabase client for one request, or null when Supabase is not configured. Never shares a session. */
export function requestSupabase(): TypedSupabaseClient | null {
  const { url, key, isConfigured } = resolvePublicSupabaseConfig();
  return isConfigured ? createSupabaseClient(url, key, { persistSession: false, autoRefreshToken: false }) : null;
}

/** The local store sends no codes, so it must never serve real users. */
export const localAuthAllowed = () => process.env.NODE_ENV !== 'production';

/** No email in local mode: show the code to the developer instead of sending it. */
export function otpSent(request: Request, phone: string, localCode?: string | null, extra: Partial<AuthApiResponse> = {}, status = 200) {
  if (localCode) console.info(`[auth] Local OTP for ${phone}: ${localCode}`);
  return reply(
    request,
    { success: true, otpRequired: true, phone, retryAfter: RESEND_SECONDS, ...(localCode ? { devOtp: localCode } : {}), ...extra },
    status
  );
}

/** Browsers get an httpOnly cookie. The mobile app gets the token to keep in its own storage. */
export function localSignedIn(request: Request, user: SanitizedLocalUser, token: string, mobile: boolean) {
  const response = reply(request, { success: true, user, ...(mobile ? { token } : {}) });
  if (!mobile) {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_TTL_MS / 1000,
    });
  }
  return response;
}

export function sessionToken(request: Request): string | undefined {
  const bearer = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) return bearer;
  return request.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`))?.[1];
}

/** Maps Supabase Auth errors to our codes. */
export function supabaseErrorCode(error: { code?: string; status?: number; message?: string }): AuthApiCode {
  switch (error.code) {
    case 'invalid_credentials':
      return 'INVALID_CREDENTIALS';
    case 'phone_not_confirmed':
    case 'email_not_confirmed':
      return 'PHONE_NOT_VERIFIED';
    case 'user_already_exists':
    case 'phone_exists':
    case 'email_exists':
      return 'DUPLICATE_ACCOUNT';
    case 'user_banned':
      return 'ACCOUNT_BLOCKED';
    case 'otp_expired':
      // Supabase uses this code for wrong codes too
      return 'OTP_INVALID';
    case 'over_sms_send_rate_limit':
      return 'OTP_TOO_SOON';
    case 'over_request_rate_limit':
      return 'TOO_MANY_ATTEMPTS';
    case 'phone_provider_disabled':
    case 'sms_send_failed':
    case 'signup_disabled':
    // The send-sms hook did not answer in time or answered wrongly
    case 'hook_timeout':
    case 'hook_timeout_after_retry':
    case 'hook_payload_invalid_content_type':
      return 'NOT_CONFIGURED';
    default:
      return error.status === 429 ? 'TOO_MANY_ATTEMPTS' : 'SERVER_ERROR';
  }
}
