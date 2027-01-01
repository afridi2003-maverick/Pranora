import { NextRequest, NextResponse } from 'next/server';
import { AssistantRequestSchema } from '@pranora/validation';
import { badRequest, readJsonObject } from '../../../../lib/adminAuth';
import { requireCaller } from '../../../../lib/callAccess';
import { leaveCallLine, takeCallTurn } from '../../../../lib/callLine';
import { giveSlotBack, takeRequestSlot } from '../../../../lib/rateLimit';
import { connectVoiceCall, readOffer } from '../../../../lib/voiceCall';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const DAY = 86_400;
const CallerSchema = AssistantRequestSchema.pick({ locale: true, pet: true });

/** Starts a voice call between a pet owner's browser and the AI. The call itself does not pass through here. */
export async function POST(req: NextRequest) {
  const caller = await requireCaller(req);
  if (caller instanceof NextResponse) return caller;
  const { user, key, supabaseAdmin } = caller;

  const body = await readJsonObject(req);
  const offer = readOffer(body?.offer);
  const details = CallerSchema.safeParse(body);
  if (!offer || !details.success) return badRequest('Invalid call.');

  const place = await takeCallTurn(supabaseAdmin, user, true).catch((error: Error) => {
    console.error('[call line]', error.message);
    return null;
  });
  if (place === null) return badRequest('The line did not answer.', 502);
  if (place > 0) return badRequest('Other people are first in the line.', 409);

  // Google's free plan allows 20 requests a day. The voice trial of the admins has the other 5.
  // A call that failed is given back, so the tries have their own limit.
  const wait =
    (await takeRequestSlot('assistant-call-try', user, 3, DAY)) ||
    (await takeRequestSlot('assistant-call', user, 1, DAY)) ||
    (await takeRequestSlot('assistant-call-all', 'site', 15, DAY));
  if (wait > 0) {
    await leaveCallLine(supabaseAdmin, user);
    return badRequest('Too many calls today.', 429);
  }

  const call = await connectVoiceCall(offer, details.data, key);
  if ('failure' in call) {
    await Promise.all([leaveCallLine(supabaseAdmin, user), giveSlotBack('assistant-call', user)]);
    // Google's own limit is reached
    if (call.failure.includes(': 429')) return badRequest('Too many calls today.', 429);
    return NextResponse.json({ error: 'The AI service did not answer.', reason: call.failure }, { status: 502 });
  }
  return NextResponse.json(call, { headers: { 'Cache-Control': 'no-store' } });
}
