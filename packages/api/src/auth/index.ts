import type { UserRole, RoleStatus, Database } from '@pranora/types';
import type { TypedSupabaseClient } from '../client';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export interface UserRoleRecord {
  user_id: string;
  role: UserRole;
  status: RoleStatus;
  verified_at?: string | null;
  verified_by?: string | null;
  created_at?: string;
}

export interface AuthSessionUser {
  id: string;
  phone?: string | null;
  email?: string | null;
  roles?: UserRoleRecord[];
  profile?: ProfileRow | null;
}

/**
 * Normalizes phone numbers to Bangladeshi E.164 format (+8801XXXXXXXXX)
 */
export function normalizeBdPhone(phone: string): string {
  const digitsOnly = phone.replace(/[\s\-()]/g, '').replace(/[^\d+]/g, '');
  if (digitsOnly.startsWith('008801')) {
    return `+${digitsOnly.slice(2)}`;
  }
  if (digitsOnly.startsWith('+8801')) {
    return digitsOnly;
  }
  if (digitsOnly.startsWith('8801')) {
    return `+${digitsOnly}`;
  }
  if (digitsOnly.startsWith('01')) {
    return `+88${digitsOnly}`;
  }
  return digitsOnly;
}

export interface SignUpRequest {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface AuthAccount {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  locale: 'bn' | 'en';
  role: UserRole;
  createdAt: string;
}

export type AuthApiCode =
  | 'VALIDATION_ERROR'
  | 'DUPLICATE_ACCOUNT'
  | 'ACCOUNT_BLOCKED'
  | 'SIGNUPS_CLOSED'
  | 'INVALID_CREDENTIALS'
  | 'PHONE_NOT_VERIFIED'
  | 'OTP_INVALID'
  | 'OTP_EXPIRED'
  | 'OTP_TOO_SOON'
  | 'TOO_MANY_ATTEMPTS'
  | 'NO_PENDING_SIGNUP'
  | 'NOT_CONFIGURED'
  | 'SERVER_ERROR';

export interface AuthApiResponse {
  success: boolean;
  code?: AuthApiCode;
  /** Already in the requested language. */
  error?: string;
  fieldErrors?: Record<string, string>;
  /** An OTP was sent: ask for it next. */
  otpRequired?: boolean;
  phone?: string;
  /** Where the code was sent. */
  email?: string;
  /** Seconds until another code can be requested. */
  retryAfter?: number;
  /** Local development only, where no email is sent. */
  devOtp?: string;
  /** Local development session. */
  user?: AuthAccount | null;
  token?: string;
  /** Supabase session tokens for supabase.auth.setSession(). */
  session?: { access_token: string; refresh_token: string };
}

export interface AuthApiOptions {
  /** Origin of the web app that hosts /api/auth. Empty on the web itself. */
  baseUrl?: string;
  client?: 'web' | 'mobile';
  /** Local development session token (mobile). Browsers use a cookie. */
  token?: string | null;
}

/**
 * Sign up, OTP and login calls shared by web and mobile, so both follow the same server rules:
 * an account needs a verified email, and login needs the phone and password chosen at sign up.
 */
export function createAuthApi({ baseUrl = '', client = 'web', token }: AuthApiOptions = {}) {
  const call = async (path: string, method: string, body?: Record<string, unknown>): Promise<AuthApiResponse> => {
    const response = await fetch(`${baseUrl}/api/auth/${path}`, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify({ ...body, client }),
    });
    const data = (await response.json().catch(() => null)) as AuthApiResponse | null;
    return data ?? { success: false, code: 'SERVER_ERROR' };
  };

  return {
    signUp: (input: SignUpRequest, locale: 'bn' | 'en') => call('signup', 'POST', { ...input, locale }),
    verifyOtp: (
      input: { phone: string; code: string; password: string; fullName?: string; email?: string },
      locale: 'bn' | 'en'
    ) => call('verify-otp', 'POST', { ...input, locale }),
    resendOtp: (input: { phone: string; email?: string; password: string }, locale: 'bn' | 'en') =>
      call('resend-otp', 'POST', { ...input, locale }),
    /** Emails a password link and the login phone number to the account with this phone or email. */
    forgotPassword: (identifier: string, locale: 'bn' | 'en') =>
      call('forgot-password', 'POST', { identifier, locale }),
    login: (input: { phone: string; password: string }, locale: 'bn' | 'en') =>
      call('login', 'POST', { ...input, locale }),
    getSession: () => call('session', 'GET'),
    endSession: () => call('session', 'DELETE'),
  };
}

/** The local development account in the shape of a profile row, so screens need only one shape. */
export function accountToProfile(account: AuthAccount): ProfileRow {
  return {
    id: account.id,
    full_name: account.fullName,
    phone: account.phone,
    email: account.email,
    locale: account.locale,
    created_at: account.createdAt,
    updated_at: account.createdAt,
  } as ProfileRow;
}

/**
 * Send Phone OTP via Supabase Auth
 */
export async function signInWithPhoneOtp(
  client: TypedSupabaseClient,
  phone: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  const normalized = normalizeBdPhone(phone);
  const { error } = await client.auth.signInWithOtp({
    phone: normalized,
  });

  if (error) {
    return { success: false, error: error.message, code: error.code };
  }

  return { success: true };
}

/**
 * Verify Phone OTP
 */
export async function verifyPhoneOtp(
  client: TypedSupabaseClient,
  phone: string,
  token: string
): Promise<{ success: boolean; session?: any; error?: string; code?: string }> {
  const normalized = normalizeBdPhone(phone);
  const { data, error } = await client.auth.verifyOtp({
    phone: normalized,
    token: token.trim(),
    type: 'sms',
  });

  if (error) {
    return { success: false, error: error.message, code: error.code };
  }

  return { success: true, session: data.session };
}

/**
 * Send Email OTP / Magic Link
 */
export async function signInWithEmailOtp(
  client: TypedSupabaseClient,
  email: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  const { error } = await client.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: {
      shouldCreateUser: true,
    },
  });

  if (error) {
    return { success: false, error: error.message, code: error.code };
  }

  return { success: true };
}

/**
 * Verify Email OTP
 */
export async function verifyEmailOtp(
  client: TypedSupabaseClient,
  email: string,
  token: string
): Promise<{ success: boolean; session?: any; error?: string; code?: string }> {
  const { data, error } = await client.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email',
  });

  if (error) {
    return { success: false, error: error.message, code: error.code };
  }

  return { success: true, session: data.session };
}

/**
 * Sign out current session
 */
export async function signOut(client: TypedSupabaseClient): Promise<void> {
  const { error } = await client.auth.signOut();
  if (error) {
    throw error;
  }
}

/**
 * Fetch current user profile
 */
export async function getProfile(
  client: TypedSupabaseClient,
  userId: string
): Promise<ProfileRow | null> {
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    if (error.code === 'PGRST116') {
      return null;
    }
    throw error;
  }

  return data;
}

/**
 * Update current user profile
 */
export async function updateProfile(
  client: TypedSupabaseClient,
  userId: string,
  updates: ProfileUpdate
): Promise<ProfileRow> {
  const { data, error } = await client
    .from('profiles')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Get all roles for a user
 */
export async function getUserRoles(
  client: TypedSupabaseClient,
  userId: string
): Promise<UserRoleRecord[]> {
  const { data, error } = await client
    .from('user_roles')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    throw error;
  }

  return (data as UserRoleRecord[]) ?? [];
}

/**
 * Check if a user holds a specific verified role
 */
export async function checkHasRole(
  client: TypedSupabaseClient,
  userId: string,
  role: UserRole
): Promise<boolean> {
  const { data, error } = await client.rpc('has_role', {
    target_user_id: userId,
    check_role: role,
  });

  if (error) {
    return false;
  }

  return !!data;
}

/**
 * Request a new role for a user (status starts pending)
 */
export async function requestRole(
  client: TypedSupabaseClient,
  userId: string,
  role: UserRole,
  licenceNumber?: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  const { error } = await client.from('user_roles').insert({
    user_id: userId,
    role,
    status: role === 'owner' ? 'verified' : 'pending',
    ...(licenceNumber ? { licence_number: licenceNumber } : {}),
  });

  if (error) {
    return { success: false, error: error.message, code: error.code };
  }

  return { success: true };
}

/** Sends a rejected role request to the admins again. An empty number keeps the earlier one. */
export async function reapplyForRole(
  client: TypedSupabaseClient,
  role: UserRole,
  licenceNumber?: string
): Promise<{ success: boolean; error?: string; code?: string }> {
  const { error } = await client.rpc('reapply_for_role', {
    p_role: role,
    p_licence_number: licenceNumber || null,
  });
  return error
    ? { success: false, error: error.message, code: error.code }
    : { success: true };
}

export type EmailVerificationPurpose =
  | 'account_email'
  | 'provider_email'
  | 'shelter_email';

export interface RequestEmailVerificationInput {
  email: string;
  purpose?: EmailVerificationPurpose;
  providerId?: string | null;
  locale?: 'bn' | 'en';
  appBaseUrl?: string;
}

export interface RequestEmailVerificationResult {
  success: boolean;
  code?: string;
  verificationId?: string;
  email?: string;
  purpose?: EmailVerificationPurpose;
  expiresAt?: string;
  delivery?: string;
  error?: string;
  /** Populated only when client is null (local unconfigured demo mode). */
  demoCode?: string;
  /** Populated only when client is null (local unconfigured demo mode). */
  demoToken?: string;
}

export interface ConfirmEmailVerificationInput {
  email?: string;
  code?: string;
  token?: string;
  purpose?: EmailVerificationPurpose;
}

export interface ConfirmEmailVerificationResult {
  success: boolean;
  verificationId?: string;
  email?: string;
  purpose?: EmailVerificationPurpose;
  providerId?: string | null;
  verifiedAt?: string;
  error?: string;
  code?: string;
}

export interface PendingEmailVerification {
  id: string;
  email: string;
  purpose: EmailVerificationPurpose;
  expiresAt: string;
  createdAt: string;
  attemptsRemaining: number;
}

export interface EmailVerificationStatus {
  email: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  pending: PendingEmailVerification | null;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface DemoVerificationChallenge {
  id: string;
  email: string;
  purpose: EmailVerificationPurpose;
  code: string;
  token: string;
  attempts: number;
  maxAttempts: number;
  expiresAtMs: number;
  createdAtMs: number;
  verifiedAt: string | null;
}

const demoVerificationState: {
  email: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  challenges: DemoVerificationChallenge[];
} = {
  email: null,
  emailVerified: false,
  emailVerifiedAt: null,
  challenges: [],
};

/**
 * Reset local in-memory demo verification state (primarily for unit tests).
 */
export function resetDemoEmailVerificationState(): void {
  demoVerificationState.email = null;
  demoVerificationState.emailVerified = false;
  demoVerificationState.emailVerifiedAt = null;
  demoVerificationState.challenges = [];
}

/**
 * Request an email verification challenge (6-digit code + clickable link)
 * via the `send-email` Supabase Edge Function.
 * When `client` is null (local unconfigured demo mode), runs an isolated
 * in-memory simulation without invoking Supabase.
 */
export async function requestEmailVerification(
  client: TypedSupabaseClient | null,
  input: RequestEmailVerificationInput
): Promise<RequestEmailVerificationResult> {
  const email = (input.email || '').trim().toLowerCase();
  const purpose: EmailVerificationPurpose = input.purpose ?? 'account_email';
  const locale = input.locale === 'en' ? 'en' : 'bn';
  const providerId = input.providerId ?? null;

  if (!SIMPLE_EMAIL_REGEX.test(email)) {
    return { success: false, error: 'Valid email address is required' };
  }

  if (purpose !== 'account_email' && !providerId) {
    return {
      success: false,
      error: 'providerId is required for provider or shelter email verification',
    };
  }

  if (!client) {
    const nowMs = Date.now();
    const latestForPurpose = [...demoVerificationState.challenges]
      .reverse()
      .find((c) => c.purpose === purpose);

    if (latestForPurpose && nowMs - latestForPurpose.createdAtMs < 60_000) {
      const waitSec = Math.ceil((60_000 - (nowMs - latestForPurpose.createdAtMs)) / 1000);
      return {
        success: false,
        error: `Please wait ${waitSec}s before requesting another verification email`,
      };
    }

    const demoCode = String(Math.floor(100000 + Math.random() * 900000));
    const demoToken = `demo_${nowMs.toString(16)}_${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`;
    const verificationId = `demo-verif-${nowMs}`;
    const expiresAt = new Date(nowMs + 10 * 60_000).toISOString();

    for (const c of demoVerificationState.challenges) {
      if (c.purpose === purpose && !c.verifiedAt) {
        c.expiresAtMs = Math.min(c.expiresAtMs, nowMs);
      }
    }

    demoVerificationState.challenges.push({
      id: verificationId,
      email,
      purpose,
      code: demoCode,
      token: demoToken,
      attempts: 0,
      maxAttempts: 5,
      expiresAtMs: nowMs + 10 * 60_000,
      createdAtMs: nowMs,
      verifiedAt: null,
    });

    return {
      success: true,
      verificationId,
      email,
      purpose,
      expiresAt,
      delivery: 'console_dev',
      demoCode,
      demoToken,
    };
  }

  const { data, error } = await client.functions.invoke('send-email', {
    body: {
      action: 'request_verification',
      email,
      purpose,
      providerId,
      locale,
      appBaseUrl: input.appBaseUrl,
    },
  });

  if (error) {
    return {
      success: false,
      error: error.message || 'Unable to send verification email',
    };
  }

  const resp = (data ?? {}) as Record<string, unknown>;
  if (resp.error) {
    return { success: false, error: String(resp.error) };
  }

  return {
    success: Boolean(resp.success ?? true),
    verificationId: resp.verificationId ? String(resp.verificationId) : undefined,
    email: resp.email ? String(resp.email) : email,
    purpose: (resp.purpose as EmailVerificationPurpose) ?? purpose,
    expiresAt: resp.expiresAt ? String(resp.expiresAt) : undefined,
    delivery: resp.delivery ? String(resp.delivery) : undefined,
  };
}

/**
 * Confirm email verification using either a clickable `token` OR (`email` + 6-digit `code`).
 */
export async function confirmEmailVerification(
  client: TypedSupabaseClient | null,
  input: ConfirmEmailVerificationInput
): Promise<ConfirmEmailVerificationResult> {
  const token = input.token?.trim();
  const email = input.email?.trim().toLowerCase();
  const code = input.code?.trim();
  const purpose: EmailVerificationPurpose = input.purpose ?? 'account_email';

  if (!token && (!email || !code || !/^\d{6}$/.test(code))) {
    return {
      success: false,
      error: 'Provide a valid verification link token or email with 6-digit code',
    };
  }

  if (!client) {
    const nowMs = Date.now();
    const challenge = token
      ? demoVerificationState.challenges.find((c) => c.token === token)
      : [...demoVerificationState.challenges]
          .reverse()
          .find(
            (c) =>
              c.email === email &&
              c.purpose === purpose &&
              c.verifiedAt === null
          );

    if (!challenge) {
      return { success: false, error: 'Verification challenge not found' };
    }
    if (challenge.verifiedAt) {
      return { success: false, error: 'This email has already been verified' };
    }
    if (challenge.expiresAtMs <= nowMs) {
      return { success: false, error: 'Verification code or link has expired' };
    }

    if (!token) {
      if (challenge.attempts >= challenge.maxAttempts) {
        return {
          success: false,
          error: 'Maximum verification attempts exceeded. Please request a new code.',
        };
      }
      if (challenge.code !== code) {
        challenge.attempts += 1;
        const left = Math.max(0, challenge.maxAttempts - challenge.attempts);
        return {
          success: false,
          error: `Invalid verification code (${left} attempts remaining)`,
        };
      }
    }

    const verifiedAt = new Date(nowMs).toISOString();
    challenge.verifiedAt = verifiedAt;
    if (challenge.purpose === 'account_email') {
      demoVerificationState.email = challenge.email;
      demoVerificationState.emailVerified = true;
      demoVerificationState.emailVerifiedAt = verifiedAt;
    }

    return {
      success: true,
      verificationId: challenge.id,
      email: challenge.email,
      purpose: challenge.purpose,
      providerId: null,
      verifiedAt,
    };
  }

  const { data, error } = await client.rpc('confirm_email_verification', {
    p_email: email ?? null,
    p_code: code ?? null,
    p_token: token ?? null,
    p_purpose: purpose,
  });

  if (error) {
    return {
      success: false,
      error: error.message || 'Email verification failed',
    };
  }

  const result = (data ?? {}) as {
    success?: boolean;
    code?: string;
    verification_id?: string;
    email?: string;
    purpose?: EmailVerificationPurpose;
    provider_id?: string | null;
    verified_at?: string;
  };

  if (result.success === false) {
    return { success: false, code: result.code, error: 'Email verification failed' };
  }

  return {
    success: Boolean(result.success ?? true),
    verificationId: result.verification_id,
    email: result.email ?? email,
    purpose: result.purpose ?? purpose,
    providerId: result.provider_id ?? null,
    verifiedAt: result.verified_at,
  };
}

/**
 * Fetch the authenticated user's email verification status and pending challenge metadata.
 */
export async function getEmailVerificationStatus(
  client: TypedSupabaseClient | null
): Promise<EmailVerificationStatus> {
  if (!client) {
    const nowMs = Date.now();
    const pending = [...demoVerificationState.challenges]
      .reverse()
      .find(
        (c) =>
          c.purpose === 'account_email' &&
          c.verifiedAt === null &&
          c.expiresAtMs > nowMs
      );

    return {
      email: demoVerificationState.email,
      emailVerified: demoVerificationState.emailVerified,
      emailVerifiedAt: demoVerificationState.emailVerifiedAt,
      pending: pending
        ? {
            id: pending.id,
            email: pending.email,
            purpose: pending.purpose,
            expiresAt: new Date(pending.expiresAtMs).toISOString(),
            createdAt: new Date(pending.createdAtMs).toISOString(),
            attemptsRemaining: Math.max(0, pending.maxAttempts - pending.attempts),
          }
        : null,
    };
  }

  const { data, error } = await client.rpc('get_email_verification_status');
  if (error) {
    throw error;
  }

  const res = (data ?? {}) as {
    email?: string | null;
    email_verified?: boolean;
    email_verified_at?: string | null;
    pending?: {
      id: string;
      email: string;
      purpose: EmailVerificationPurpose;
      expires_at: string;
      created_at: string;
      attempts_remaining: number;
    } | null;
  };

  return {
    email: res.email ?? null,
    emailVerified: Boolean(res.email_verified),
    emailVerifiedAt: res.email_verified_at ?? null,
    pending: res.pending
      ? {
          id: res.pending.id,
          email: res.pending.email,
          purpose: res.pending.purpose,
          expiresAt: res.pending.expires_at,
          createdAt: res.pending.created_at,
          attemptsRemaining: res.pending.attempts_remaining,
        }
      : null,
  };
}
