import { NextRequest, NextResponse } from 'next/server';
import { badRequest, readJsonObject, requireAdmin } from '../../../../lib/adminAuth';
import { isAssistantSwitchedOn } from '../../../../lib/assistantAccess';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { connectVoiceCall, readOffer } from '../../../../lib/voiceCall';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const DAY = 86_400;

/** Starts a voice call between an admin's browser and the AI. The call itself does not pass through here. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return badRequest('The AI service is not set up yet.', 503);
  if (!(await isAssistantSwitchedOn(ctx.supabaseAdmin))) return badRequest('The AI assistant is switched off.', 503);

  const offer = readOffer((await readJsonObject(req))?.offer);
  if (!offer) return badRequest('Invalid call.');

  // Google's free plan allows 20 requests a day. Pet owners have the other 15.
  const wait =
    (await takeRequestSlot('voice-trial', ctx.adminUser.id, 5, DAY)) ||
    (await takeRequestSlot('voice-trial-all', 'site', 5, DAY));
  if (wait > 0) return badRequest('Too many calls today.', 429);

  const call = await connectVoiceCall(offer, { locale: 'bn' }, key);
  if ('failure' in call) {
    return NextResponse.json({ error: 'The AI service did not answer.', reason: call.failure }, { status: 502 });
  }
  return NextResponse.json(call, { headers: { 'Cache-Control': 'no-store' } });
}
