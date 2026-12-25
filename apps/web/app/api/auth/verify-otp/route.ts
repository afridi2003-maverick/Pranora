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
import { releaseUnverifiedPhone } from '../../../../lib/auth-email';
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
      const admin = serviceSupabase();
      if (!admin) return fail(request, 'NOT_CONFIGURED', lang);
      if (!email) return fail(request, 'VALIDATION_ERROR', lang);

      // Someone else may have opened an account with this phone since the code was sent
      const { data: taken } = await admin.rpc('check_signup_duplicates', { p_phone: phone, p_email: '' });
      if ((taken as { phone_exists?: boolean } | null)?.phone_exists) return fail(request, 'DUPLICATE_ACCOUNT', lang);

      const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
      if (error || !data.session || !data.user) {
        return fail(request, error ? supabaseErrorCode(error) : 'OTP_INVALID', lang);
      }

      // Supabase keeps the details of the first unverified sign up for an email. Whoever holds the
      // inbox decides, so replace them with what this person entered, above all the password.
      const { error: updateError } = await supabase.auth.updateUser({
        password,
        ...(fullName && { data: { full_name: fullName, locale } }),
      });
      if (updateError && updateError.code !== 'same_password') {
        console.error('[auth] updateUser after OTP', updateError.code, updateError.message);
        await supabase.auth.signOut();
        return fail(request, 'SERVER_ERROR', lang);
      }

      await releaseUnverifiedPhone(admin, phone, data.user.id);
      const { error: profileError } = await admin
        .from('profiles')
        .update({
          ...(fullName && { full_name: fullName, locale }),
          phone,
          email,
          email_verified: true,
          email_verified_at: new Date().toISOString(),
        })
        .eq('id', data.user.id);
      if (profileError) {
        // Without the phone this person could not log in with it, so do not report success
        console.error('[auth] profile after OTP', profileError.code);
        await supabase.auth.signOut();
        return fail(request, profileError.code === '23505' ? 'DUPLICATE_ACCOUNT' : 'SERVER_ERROR', lang);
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
