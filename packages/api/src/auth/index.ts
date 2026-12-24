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
  | 'DUPLICATE_PHONE'
  | 'DUPLICATE_EMAIL'
  | 'DUPLICATE_BOTH'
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
  /** Seconds until another code can be requested. */
  retryAfter?: number;
  /** Local development only, where no SMS is sent. */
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
 * an account needs a verified phone, and login needs the phone and password chosen at sign up.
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
    resendOtp: (phone: string, locale: 'bn' | 'en') => call('resend-otp', 'POST', { phone, locale }),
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
  role: UserRole
): Promise<{ success: boolean; error?: string }> {
  const { error } = await client.from('user_roles').insert({
    user_id: userId,
    role,
    status: role === 'owner' ? 'verified' : 'pending',
  });

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}
