import { NextRequest, NextResponse } from 'next/server';
import { badRequest, requireAuth } from '../../../../../lib/adminAuth';
import { requireCaller } from '../../../../../lib/callAccess';
import { leaveCallLine, takeCallTurn } from '../../../../../lib/callLine';
import { isSlotUsedUp } from '../../../../../lib/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Joins the line for a voice call. Asked again every few seconds, or the place is lost. */
export async function POST(req: NextRequest) {
  const caller = await requireCaller(req);
  if (caller instanceof NextResponse) return caller;
  // Nobody should wait for a call that they cannot have today
  const used = await Promise.all([
    isSlotUsedUp('assistant-call', caller.user, 1),
    isSlotUsedUp('assistant-call-all', 'site', 15),
  ]);
  if (used.includes(true)) {
    await leaveCallLine(caller.supabaseAdmin, caller.user);
    return badRequest('Too many calls today.', 429);
  }
  try {
    const place = await takeCallTurn(caller.supabaseAdmin, caller.user, false);
    return NextResponse.json({ place }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[call line]', error instanceof Error ? error.message : 'unknown');
    return badRequest('The line did not answer.', 502);
  }
}

/** Leaves the line, or gives the place of a finished call to the next person. */
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  await leaveCallLine(auth.supabaseAdmin, auth.user.id);
  return NextResponse.json({ ok: true });
}
