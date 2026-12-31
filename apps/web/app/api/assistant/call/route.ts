import { NextRequest, NextResponse } from 'next/server';
import { AssistantRequestSchema } from '@pranora/validation';
import { badRequest, readJsonObject, requireAuth } from '../../../../lib/adminAuth';
import { isAccountActive, isAssistantForPerson, readAssistantSwitches } from '../../../../lib/assistantAccess';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { connectVoiceCall, readOffer } from '../../../../lib/voiceCall';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const DAY = 86_400;
const CallerSchema = AssistantRequestSchema.pick({ locale: true, pet: true });

/** Starts a voice call between a pet owner's browser and the AI. The call itself does not pass through here. */
export async function POST(req: NextRequest) {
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

  const body = await readJsonObject(req);
  const offer = readOffer(body?.offer);
  const caller = CallerSchema.safeParse(body);
  if (!offer || !caller.success) return badRequest('Invalid call.');

  // Google's free plan allows 20 requests a day. The voice trial of the admins has the other 5.
  const wait =
    (await takeRequestSlot('assistant-call', user, 1, DAY)) ||
    (await takeRequestSlot('assistant-call-all', 'site', 15, DAY));
  if (wait > 0) return badRequest('Too many calls today.', 429);

  const call = await connectVoiceCall(offer, caller.data, key);
  if ('failure' in call) {
    // Google's own limit is reached
    if (call.failure.includes(': 429')) return badRequest('Too many calls today.', 429);
    return NextResponse.json({ error: 'The AI service did not answer.', reason: call.failure }, { status: 502 });
  }
  return NextResponse.json(call, { headers: { 'Cache-Control': 'no-store' } });
}
