import { resendSignUpOtpSchema } from '@pranora/validation';
import {
  fail,
  handleAuth,
  limited,
  localAuthAllowed,
  otpSent,
  preflight,
  requestSupabase,
} from '../../../../lib/auth-server';
import { sendSignupCode } from '../../../../lib/auth-email';
import { resendLocalOtp } from '../../../../lib/local-auth-flow';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  return handleAuth(request, resendSignUpOtpSchema, async ({ phone, email, password }, lang) => {
    const blocked = await limited(request, phone, lang);
    if (blocked) return blocked;

    if (requestSupabase()) {
      if (!email) return fail(request, 'VALIDATION_ERROR', lang);
      const { code, retryAfter } = await sendSignupCode({ email, password }, lang);
      // Not told apart here: a new code is never needed for an account that is already open
      if (code && code !== 'DUPLICATE_ACCOUNT') return fail(request, code, lang, { retryAfter });
      return otpSent(request, phone, null, { email });
    }
    if (!localAuthAllowed()) return fail(request, 'NOT_CONFIGURED', lang);
    return otpSent(request, phone, resendLocalOtp(phone), { email });
  });
}
