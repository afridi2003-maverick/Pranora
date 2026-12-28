import { loginSchema } from '@pranora/validation';
import type { AuthApiResponse } from '@pranora/api';
import {
  fail,
  handleAuth,
  limited,
  localAuthAllowed,
  localSignedIn,
  preflight,
  reply,
  requestSupabase,
  serviceSupabase,
  supabaseErrorCode,
} from '../../../../lib/auth-server';
import { findAuthEmail, sendSignupCode } from '../../../../lib/auth-email';
import { AuthFlowError, createLocalSession, loginLocalUser, resendLocalOtp } from '../../../../lib/local-auth-flow';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

/** No code is involved in login, so the general email message would confuse here. Only the web form accepts an email. */
const PHONE_LOGIN_OFF = {
  web: {
    bn: 'এই মুহূর্তে মোবাইল নম্বর দিয়ে লগইন চালু নেই। আপনার ইমেইল দিয়ে লগইন করুন।',
    en: 'Phone login is not available right now. Log in with your email instead.',
  },
  mobile: {
    bn: 'এই মুহূর্তে মোবাইল নম্বর দিয়ে লগইন চালু নেই। পরে আবার চেষ্টা করুন।',
    en: 'Phone login is not available right now. Please try again later.',
  },
};

/** The same for an unknown number and a wrong password, so it tells nobody which numbers have an account. */
const PHONE_LOGIN_REFUSED = {
  bn: 'মোবাইল নম্বর বা পাসওয়ার্ড মেলেনি। আপনার অ্যাকাউন্টে নম্বর যোগ করা না থাকলে ইমেইল দিয়ে লগইন করুন, তারপর ড্যাশবোর্ড থেকে নম্বর যোগ করুন।',
  en: 'Phone number or password is incorrect. If your account has no number yet, log in with your email, then add it from your dashboard.',
};

/** Phone and password only. An unfinished sign up with the right password continues at the OTP step. */
export async function POST(request: Request) {
  return handleAuth(request, loginSchema, async ({ phone, password }, lang, mobile) => {
    const blocked = await limited(request, phone, lang);
    if (blocked) return blocked;

    const unverified = (extra: Partial<AuthApiResponse>) =>
      fail(request, 'PHONE_NOT_VERIFIED', lang, { otpRequired: true, phone, retryAfter: 60, ...extra });

    const phoneLoginOff = () =>
      fail(request, 'NOT_CONFIGURED', lang, { error: PHONE_LOGIN_OFF[mobile ? 'mobile' : 'web'][lang] });

    const refused = () =>
      fail(request, 'INVALID_CREDENTIALS', lang, mobile ? {} : { error: PHONE_LOGIN_REFUSED[lang] });

    const supabase = requestSupabase();
    if (supabase) {
      // Accounts are kept by email in Supabase, so phone login needs no SMS provider
      const admin = serviceSupabase();
      if (!admin) return phoneLoginOff();
      const account = await findAuthEmail(admin, phone);
      // An unknown phone still goes to Supabase, so it is answered like a wrong password
      const byEmail = account.found ? account.email : 'no-account@pranora.invalid';
      const { data, error } = await supabase.auth.signInWithPassword(
        byEmail ? { email: byEmail, password } : { phone, password }
      );
      if (error) {
        const code = supabaseErrorCode(error);
        if (!account.found || code === 'INVALID_CREDENTIALS') return refused();
        if (code === 'NOT_CONFIGURED') {
          console.error('[auth] login', error.code, error.message);
          return phoneLoginOff();
        }
        if (code !== 'PHONE_NOT_VERIFIED') return fail(request, code, lang);
        // Older sign ups that only had a phone cannot get a code any more
        if (!byEmail) return fail(request, 'NO_PENDING_SIGNUP', lang);
        const sent = await sendSignupCode({ email: byEmail, password }, lang);
        // A code sent a moment ago can still be used. In any other case there is no code to ask for.
        if (sent.code && sent.code !== 'OTP_TOO_SOON' && sent.code !== 'TOO_MANY_ATTEMPTS') {
          return fail(request, sent.code, lang);
        }
        return unverified({ email: byEmail, retryAfter: sent.retryAfter ?? 60 });
      }
      const { access_token, refresh_token } = data.session;
      return reply(request, { success: true, session: { access_token, refresh_token } });
    }

    if (!localAuthAllowed()) return fail(request, 'NOT_CONFIGURED', lang);
    try {
      const user = loginLocalUser(phone, password);
      return localSignedIn(request, user, createLocalSession(user.id), mobile);
    } catch (err) {
      if (!(err instanceof AuthFlowError) || err.code !== 'PHONE_NOT_VERIFIED') throw err;
      try {
        const devOtp = resendLocalOtp(phone);
        console.info(`[auth] Local OTP for ${phone}: ${devOtp}`);
        return unverified(devOtp ? { devOtp } : {});
      } catch (resendError) {
        // The last code is recent enough to still be used
        if (!(resendError instanceof AuthFlowError)) throw resendError;
        return unverified({ retryAfter: resendError.retryAfter });
      }
    }
  });
}
