import { NextRequest, NextResponse } from 'next/server';
import {
  cleanAssessment,
  evaluateUserMessageGuardrails,
  getServiceLinks,
  removeUnsafeAdvice,
  type AssistantAnswer,
} from '@pranora/api';
import { AssistantRequestSchema } from '@pranora/validation';
import { badRequest, getSupabaseAdminClient, readJsonObject, requireAuth } from '../../../lib/adminAuth';
import { isAccountActive, isAssistantForPerson, isAssistantSwitchedOn, readAssistantSwitches } from '../../../lib/assistantAccess';
import { askAssistant, isAssistantReady } from '../../../lib/assistantModel';
import { areChatsPrivate } from '../../../lib/chatPrivacy';
import { takeRequestSlot } from '../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DAY = 86_400;

/** Tells the chat whether AI answers with photos, voice calls and spoken questions are on, and chats are saved. */
export async function GET() {
  const off = { chat: false, call: false };
  const readPrivacy = async () => areChatsPrivate(getSupabaseAdminClient());
  const [isOn, canSave] = await Promise.all([
    isAssistantReady() ? readAssistantSwitches(getSupabaseAdminClient()).catch(() => off) : off,
    readPrivacy().catch(() => false),
  ]);
  // Only Google's AI can hear and talk
  const hasGoogle = Boolean(process.env.GEMINI_API_KEY?.trim());
  const body = { ready: isOn.chat, canCall: isOn.call && hasGoogle, canListen: isOn.chat && hasGoogle, canSave };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  if (!isAssistantReady()) return badRequest('The AI service is not set up yet.', 503);
  const [isActive, isAllowed, isOn] = await Promise.all([
    isAccountActive(auth.supabaseAdmin, auth.user.id),
    isAssistantForPerson(auth.supabaseAdmin, auth.user.id),
    isAssistantSwitchedOn(auth.supabaseAdmin),
  ]);
  if (!isActive || !isAllowed) return badRequest('This account cannot use the assistant.', 403);
  if (!isOn) return badRequest('The AI assistant is switched off.', 503);
  if (Number(req.headers.get('content-length') ?? 0) > 4_000_000) return badRequest('The photo is too large.', 413);

  const parsed = AssistantRequestSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) return badRequest('Invalid message.');
  const request = parsed.data;

  // Every answer costs money, so there is a limit per person and one for the whole site
  const user = auth.user.id;
  const wait =
    (await takeRequestSlot('assistant', user, 15, 600)) ||
    (await takeRequestSlot('assistant-day', user, 60, DAY)) ||
    (request.photo ? await takeRequestSlot('assistant-photo', user, 30, DAY) : 0) ||
    (await takeRequestSlot('assistant-all', 'site', 500, DAY));
  if (wait > 0) return badRequest('Too many questions. Please try again later.', 429);

  const answer = await askAssistant(request);
  const reply = 'failure' in answer ? '' : removeUnsafeAdvice(answer.reply);
  if ('failure' in answer || !reply) {
    // The reason holds only error types, so that a fault can be found without the server log
    const reason = 'failure' in answer ? answer.failure : 'unsafe advice removed';
    return NextResponse.json({ error: 'The AI service did not answer.', reason }, { status: 502 });
  }

  const assessment = answer.assessment && cleanAssessment(answer.assessment);
  // Written emergency signs count even if the model saw it more mildly
  const emergency =
    assessment?.urgency === 'emergency' || evaluateUserMessageGuardrails(request.text, request.locale).emergency;
  if (assessment && emergency) assessment.urgency = 'emergency';

  const body: AssistantAnswer = {
    reply,
    assessment,
    emergency,
    showClinics: answer.showClinics || assessment?.urgency === 'vet_soon',
    links: getServiceLinks(answer.topics, request.locale),
  };
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
