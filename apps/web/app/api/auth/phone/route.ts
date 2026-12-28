import { addLoginPhoneSchema } from '@pranora/validation';
import { fail, handleAuth, limited, preflight, reply, serviceSupabase, sessionToken } from '../../../../lib/auth-server';
import { releaseUnverifiedPhone } from '../../../../lib/auth-email';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

const NOT_ADDED = {
  bn: 'এই নম্বরটি যোগ করা যায়নি। অন্য অ্যাকাউন্টে থাকলে সেই অ্যাকাউন্ট দিয়ে লগইন করুন, অথবা অন্য নম্বর দিন।',
  en: 'This number could not be added. If it is on another account, log in with that account, or enter a different number.',
};

/** Adds the login number to a signed-in account that has none. A number that is already there stays. */
export async function POST(request: Request) {
  return handleAuth(request, addLoginPhoneSchema, async ({ phone }, lang) => {
    const blocked = await limited(request, phone, lang);
    if (blocked) return blocked;

    const admin = serviceSupabase();
    if (!admin) return fail(request, 'NOT_CONFIGURED', lang);
    const { data } = await admin.auth.getUser(sessionToken(request) ?? '');
    if (!data.user) return fail(request, 'INVALID_CREDENTIALS', lang);

    await releaseUnverifiedPhone(admin, phone, data.user.id);
    const { data: saved, error } = await admin
      .from('profiles')
      .update({ phone })
      .eq('id', data.user.id)
      .is('phone', null)
      .select('id')
      .maybeSingle();
    if (error && error.code !== '23505') {
      console.error('[auth] add phone', error.code);
      return fail(request, 'SERVER_ERROR', lang);
    }
    if (!saved) return fail(request, 'DUPLICATE_ACCOUNT', lang, { error: NOT_ADDED[lang] });
    return reply(request, { success: true, phone });
  });
}
