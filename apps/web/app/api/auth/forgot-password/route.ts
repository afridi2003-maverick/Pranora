import { after } from 'next/server';
import { forgotPasswordSchema } from '@pranora/validation';
import { fail, handleAuth, limited, preflight, reply } from '../../../../lib/auth-server';
import { canSendAuthEmail, sendResetEmail } from '../../../../lib/auth-email';

export const runtime = 'nodejs';
export const OPTIONS = preflight;

/** Takes the phone or email of an account. The answer is the same whether or not it exists. */
export async function POST(request: Request) {
  return handleAuth(request, forgotPasswordSchema, async ({ identifier }, lang) => {
    const who = identifier.includes('@') ? { email: identifier } : { phone: identifier };
    const blocked = await limited(request, identifier, lang);
    if (blocked) return blocked;
    if (!canSendAuthEmail()) return fail(request, 'NOT_CONFIGURED', lang);

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || new URL(request.url).origin;
    // After the answer, so its timing does not tell either
    after(() =>
      sendResetEmail(who, lang, baseUrl).catch((err) =>
        console.error('[auth] reset email', err instanceof Error ? err.message : err)
      )
    );
    return reply(request, { success: true });
  });
}
