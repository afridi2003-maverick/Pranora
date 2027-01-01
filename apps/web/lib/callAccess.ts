import { NextRequest, NextResponse } from 'next/server';
import { badRequest, requireAuth } from './adminAuth';
import { isAccountActive, isAssistantForPerson, readAssistantSwitches } from './assistantAccess';

/** The signed-in person who may have a voice call now, or the refusal to send back. */
export async function requireCaller(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return badRequest('The AI service is not set up yet.', 503);

  const user = auth.user.id;
  const [isActive, isAllowed, isOn] = await Promise.all([
    isAccountActive(auth.supabaseAdmin, user),
    isAssistantForPerson(auth.supabaseAdmin, user),
    readAssistantSwitches(auth.supabaseAdmin),
  ]);
  if (!isActive || !isAllowed) return badRequest('This account cannot use the assistant.', 403);
  if (!isOn.call) return badRequest('Voice calls are switched off.', 503);
  return { user, key, supabaseAdmin: auth.supabaseAdmin };
}
