import { resendSignUpOtpSchema } from '@pranora/validation';
import {
  fail,
  handleAuth,
  limited,
  localAuthAllowed,
  otpSent,
  preflight,
  requestSupabase,
  supabaseErrorCode,
} from '../../../../lib/auth-server';
import { resendLocalOtp } from '../../../../lib/local-auth-flow';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

export async function POST(request: Request) {
  return handleAuth(request, resendSignUpOtpSchema, async ({ phone }, lang) => {
    const blocked = await limited(request, phone, lang);
    if (blocked) return blocked;

    const supabase = requestSupabase();
    if (supabase) {
      const { error } = await supabase.auth.resend({ type: 'sms', phone });
      return error ? fail(request, supabaseErrorCode(error), lang) : otpSent(request, phone);
    }
    if (!localAuthAllowed()) return fail(request, 'NOT_CONFIGURED', lang);
    return otpSent(request, phone, resendLocalOtp(phone));
  });
}
