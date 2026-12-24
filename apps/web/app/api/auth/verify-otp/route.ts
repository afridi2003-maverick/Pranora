import { verifySignUpOtpSchema } from '@pranora/validation';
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
import { createLocalSession, verifyLocalSignup } from '../../../../lib/local-auth-flow';
import { DuplicateUserError } from '../../../../lib/local-auth-store';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

/** Step 2 of sign up: a correct code opens the account and signs the user in. */
export async function POST(request: Request) {
  return handleAuth(request, verifySignUpOtpSchema, async (input, lang, mobile) => {
    const { phone, code, password, fullName, email, locale } = input;
    const blocked = await limited(request, phone, lang);
    if (blocked) return blocked;

    const supabase = requestSupabase();

    if (supabase) {
      const { data, error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'sms' });
      if (error || !data.session || !data.user) {
        return fail(request, error ? supabaseErrorCode(error) : 'OTP_INVALID', lang);
      }

      // Supabase keeps the details of the first unverified sign up for a phone. Whoever holds the phone
      // decides, so replace them with what this person entered, above all the password.
      const { error: updateError } = await supabase.auth.updateUser({
        password,
        ...(fullName && { data: { full_name: fullName, phone, email, locale } }),
      });
      if (updateError && updateError.code !== 'same_password') {
        console.error('[auth] updateUser after OTP', updateError.code, updateError.message);
        await supabase.auth.signOut();
        return fail(request, 'SERVER_ERROR', lang);
      }

      const profiles = supabase.from('profiles');
      if (fullName) await profiles.update({ full_name: fullName, phone, locale }).eq('id', data.user.id);
      if (email) {
        // Separate, because another account may have taken this email since sign up
        const { error: emailError } = await profiles.update({ email: email.toLowerCase() }).eq('id', data.user.id);
        if (emailError) console.warn('[auth] email not saved to profile', emailError.code);
        else if (!data.user.email) {
          // Password reset is sent to this address, so Supabase Auth has to know it too
          const { error: resetError } =
            (await serviceSupabase()?.auth.admin.updateUserById(data.user.id, { email: email.toLowerCase() })) ?? {};
          if (resetError) console.warn('[auth] email not saved for password reset', resetError.code);
        }
      }

      const { data: current } = await supabase.auth.getSession();
      const { access_token, refresh_token } = current.session ?? data.session;
      return reply(request, { success: true, session: { access_token, refresh_token } });
    }

    if (!localAuthAllowed()) return fail(request, 'NOT_CONFIGURED', lang);
    try {
      const user = verifyLocalSignup({ phone, code, password });
      return localSignedIn(request, user, createLocalSession(user.id), mobile);
    } catch (err) {
      if (err instanceof DuplicateUserError) return fail(request, 'DUPLICATE_ACCOUNT', lang);
      throw err;
    }
  });
}
