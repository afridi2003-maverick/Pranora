import { NextRequest, NextResponse } from 'next/server';
import { badRequest, readJsonObject, requireAdmin } from '../../../../lib/adminAuth';
import { isAssistantSwitchedOn } from '../../../../lib/assistantAccess';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { connectVoiceCall } from '../../../../lib/voiceTrial';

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

  const offer = (await readJsonObject(req))?.offer;
  if (typeof offer !== 'string' || !offer.startsWith('v=0') || offer.length > 20_000) {
    return badRequest('Invalid call.');
  }

  // Every call costs money
  const wait =
    (await takeRequestSlot('voice-trial', ctx.adminUser.id, 20, DAY)) ||
    (await takeRequestSlot('voice-trial-all', 'site', 40, DAY));
  if (wait > 0) return badRequest('Too many calls today.', 429);

  const call = await connectVoiceCall(offer, key);
  if ('failure' in call) {
    return NextResponse.json({ error: 'The AI service did not answer.', reason: call.failure }, { status: 502 });
  }
  return NextResponse.json(call, { headers: { 'Cache-Control': 'no-store' } });
}
