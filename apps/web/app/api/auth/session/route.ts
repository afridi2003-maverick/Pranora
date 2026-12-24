import { localAuthAllowed, preflight, reply, SESSION_COOKIE, sessionToken } from '../../../../lib/auth-server';
import { deleteLocalSession, getLocalSessionUser } from '../../../../lib/local-auth-flow';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const OPTIONS = preflight;

/** Local development session. With Supabase configured, clients ask Supabase directly. */
export async function GET(request: Request) {
  const user = localAuthAllowed() ? getLocalSessionUser(sessionToken(request)) : null;
  return reply(request, { success: true, user });
}

export async function DELETE(request: Request) {
  if (localAuthAllowed()) deleteLocalSession(sessionToken(request));
  const response = reply(request, { success: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
