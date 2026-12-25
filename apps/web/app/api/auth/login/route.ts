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
  supabaseErrorCode,
} from '../../../../lib/auth-server';
import { AuthFlowError, createLocalSession, loginLocalUser, resendLocalOtp } from '../../../../lib/local-auth-flow';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

/** No code is involved in login, so the general SMS message would confuse here. Only the web form accepts an email. */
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

/** Phone and password only. An unfinished sign up with the right password continues at the OTP step. */
export async function POST(request: Request) {
  return handleAuth(request, loginSchema, async ({ phone, password }, lang, mobile) => {
    const blocked = await limited(request, phone, lang);
    if (blocked) return blocked;

    const unverified = (extra: Partial<AuthApiResponse>) =>
      fail(request, 'PHONE_NOT_VERIFIED', lang, { otpRequired: true, phone, retryAfter: 60, ...extra });

    const supabase = requestSupabase();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ phone, password });
      if (error) {
        const code = supabaseErrorCode(error);
        if (code === 'NOT_CONFIGURED') {
          console.error('[auth] login', error.code, error.message);
          return fail(request, code, lang, { error: PHONE_LOGIN_OFF[mobile ? 'mobile' : 'web'][lang] });
        }
        if (code !== 'PHONE_NOT_VERIFIED') return fail(request, code, lang);
        const { error: resendError } = await supabase.auth.resend({ type: 'sms', phone });
        if (resendError) {
          const resendCode = supabaseErrorCode(resendError);
          // A code sent a moment ago can still be used. In any other case there is no code to ask for.
          if (resendCode !== 'OTP_TOO_SOON' && resendCode !== 'TOO_MANY_ATTEMPTS') return fail(request, resendCode, lang);
        }
        return unverified({});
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
