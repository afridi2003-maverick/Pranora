import { NextRequest, NextResponse } from 'next/server';
import { SpokenQuestionSchema } from '@pranora/validation';
import { badRequest, readJsonObject, requireAuth } from '../../../../lib/adminAuth';
import {
  isAccountActive,
  isAssistantForPerson,
  isAssistantSwitchedOn,
} from '../../../../lib/assistantAccess';
import { takeRequestSlot } from '../../../../lib/rateLimit';
import { writeDownSpeech } from '../../../../lib/speechToText';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;

const DAY = 86_400;

/** Turns a spoken question from the app into text. The recording is not stored. */
export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return badRequest('The AI service is not set up yet.', 503);

  const user = auth.user.id;
  const [isActive, isAllowed, isOn] = await Promise.all([
    isAccountActive(auth.supabaseAdmin, user),
    isAssistantForPerson(auth.supabaseAdmin, user),
    isAssistantSwitchedOn(auth.supabaseAdmin),
  ]);
  if (!isActive || !isAllowed) return badRequest('This account cannot use the assistant.', 403);
  if (!isOn) return badRequest('The AI assistant is switched off.', 503);
  if (Number(req.headers.get('content-length') ?? 0) > 700_000)
    return badRequest('The recording is too long.', 413);

  const parsed = SpokenQuestionSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) return badRequest('Invalid recording.');

  // Counts with the written questions for the whole site, because the same plan pays for both
  const wait =
    (await takeRequestSlot('assistant-listen', user, 10, 600)) ||
    (await takeRequestSlot('assistant-listen-day', user, 30, DAY)) ||
    (await takeRequestSlot('assistant-all', 'site', 500, DAY));
  if (wait > 0) return badRequest('Too many questions. Please try again later.', 429);

  const text = await writeDownSpeech(parsed.data.sound, parsed.data.locale, key);
  if (text === null) return badRequest('The AI service did not answer.', 502);
  return NextResponse.json({ text }, { headers: { 'Cache-Control': 'no-store' } });
}
