import { signUpSchema } from '@pranora/validation';
import {
  fail,
  handleAuth,
  localAuthAllowed,
  otpSent,
  preflight,
  requestSupabase,
  serviceSupabase,
  supabaseErrorCode,
} from '../../../../lib/auth-server';
import { getClientIp } from '../../../../lib/adminAuth';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { startLocalSignup } from '../../../../lib/local-auth-flow';
import { DuplicateUserError } from '../../../../lib/local-auth-store';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

/** Admins can close sign up in the admin panel. */
async function signupsOpen(): Promise<boolean> {
  const { data } =
    (await serviceSupabase()?.from('app_settings').select('value').eq('key', 'feature_flags').maybeSingle()) ?? {};
  return (data?.value as { new_registrations?: boolean } | null)?.new_registrations !== false;
}

function extractFieldErrors(
  issues: Array<{ path: (string | number)[]; message: string }>,
  isBangla: boolean
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? 'form');
    if (errors[key]) continue;

    if (isBangla) {
      switch (key) {
        case 'fullName':
          errors[key] = 'আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।';
          break;
        case 'phone':
          errors[key] = issue.message.toLowerCase().includes('required')
            ? 'মোবাইল নম্বর দেওয়া আবশ্যিক।'
            : 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 01712345678 বা +8801712345678)।';
          break;
        case 'email':
          errors[key] = 'সঠিক ইমেইল ঠিকানা দিন।';
          break;
        case 'password':
          errors[key] = 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং অন্তত একটি অক্ষর ও একটি সংখ্যা থাকতে হবে।';
          break;
        case 'confirmPassword':
          errors[key] = 'পাসওয়ার্ড দুটি মিলছে না।';
          break;
        default:
          errors[key] = issue.message;
      }
    } else {
      errors[key] = issue.message;
    }
  }
  return errors;
}

/** Step 1 of sign up: checks the details and sends an OTP. The account opens in /api/auth/verify-otp. */
export async function POST(request: Request) {
  return handleAuth(
    request,
    signUpSchema,
    async ({ fullName, phone, email, password, locale }) => {
      const wait = await takeRequestSlot('signup-ip', getClientIp(request) ?? 'unknown', 20, 3600);
      if (wait > 0) return fail(request, 'TOO_MANY_ATTEMPTS', locale, { retryAfter: wait });
      if (!(await signupsOpen())) return fail(request, 'SIGNUPS_CLOSED', locale);

      const supabase = requestSupabase();

      if (supabase) {
        // Only the service key may ask which details are taken
        const { data: duplicates } =
          (await serviceSupabase()?.rpc('check_signup_duplicates', { p_phone: phone, p_email: email })) ?? {};
        const { phone_exists, email_exists } = (duplicates ?? {}) as { phone_exists?: boolean; email_exists?: boolean };
        if (phone_exists || email_exists) return fail(request, 'DUPLICATE_ACCOUNT', locale);

        const { data, error } = await supabase.auth.signUp({
          phone,
          password,
          options: { data: { full_name: fullName, phone, email, locale } },
        });
        if (error) {
          const code = supabaseErrorCode(error);
          if (code === 'DUPLICATE_ACCOUNT') return fail(request, code, locale);
          console.error('[auth] signUp', error.code, error.message);
          return fail(request, code, locale);
        }
        if (data.session) {
          // Supabase opened the account without a code: "Confirm phone" is switched off in the project
          console.error('[auth] Turn on phone confirmations in Supabase Auth, or phone numbers are not verified');
          return fail(request, 'NOT_CONFIGURED', locale);
        }
        // For a confirmed phone Supabase returns a stand-in user without identities instead of an error
        if (data.user && data.user.identities?.length === 0) return fail(request, 'DUPLICATE_ACCOUNT', locale);
        return otpSent(request, phone, null, {}, 201);
      }

      if (!localAuthAllowed()) return fail(request, 'NOT_CONFIGURED', locale);
      try {
        return otpSent(request, phone, startLocalSignup({ fullName, phone, email, password, locale }), {}, 201);
      } catch (err) {
        if (err instanceof DuplicateUserError) return fail(request, 'DUPLICATE_ACCOUNT', locale);
        throw err;
      }
    },
    (issues, lang) => {
      const fieldErrors = extractFieldErrors(issues, lang === 'bn');
      return { fieldErrors, error: Object.values(fieldErrors)[0] };
    }
  );
}
