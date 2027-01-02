import { NextRequest, NextResponse } from 'next/server';
import { reviewRescueReport } from '@pranora/api';
import { adminRescueSchema } from '@pranora/validation';
import {
  badRequest,
  readJsonObject,
  requireAdmin,
  serverError,
} from '../../../../lib/adminAuth';

export const runtime = 'nodejs';

/** Accepts or dismisses a report. The database asks every free rescuer in range about an accepted one. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const parsed = adminRescueSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) return badRequest('Invalid rescue details.');

  // Everything runs as the admin, so the database checks their rights again
  try {
    const caseId = await reviewRescueReport(ctx.asUser, parsed.data);
    if (!caseId) return NextResponse.json({ sent: false });
    const { count, error } = await ctx.asUser
      .from('rescue_assignments')
      .select('id', { count: 'exact', head: true })
      .eq('case_id', caseId)
      .eq('status', 'offered');
    // The report is accepted by now, so a failed count must not look like a failed decision
    if (error) console.error('The rescuers asked were not counted', error);
    return NextResponse.json({ sent: Boolean(error || count) });
  } catch (error) {
    return serverError('admin rescue', error);
  }
}
