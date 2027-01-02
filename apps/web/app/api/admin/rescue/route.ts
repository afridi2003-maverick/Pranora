import { NextRequest, NextResponse } from 'next/server';
import { assignRescuer, findNearbyRescuers, notify, reviewRescueReport } from '@pranora/api';
import { adminRescueSchema } from '@pranora/validation';
import {
  badRequest,
  readJsonObject,
  requireAdmin,
  serverError,
  type AdminAuthContext,
} from '../../../../lib/adminAuth';

export const runtime = 'nodejs';

/** Offers the case to a rescuer and tells them. The notice says nothing about the place or the reporter. */
async function offerCase(ctx: AdminAuthContext, caseId: string, rescuerId: string): Promise<void> {
  await assignRescuer(ctx.asUser, caseId, rescuerId);
  await notify(ctx.supabaseAdmin, {
    userId: rescuerId,
    templateKey: 'rescue_assigned',
    data: {
      body_bn: 'আপনার কাছাকাছি একটি কেস উত্তরের অপেক্ষায় আছে।',
      body_en: 'A case near you is waiting for your answer.',
    },
    channels: ['in_app'],
  }).catch((err) => console.error('Rescuer notice was not sent', err));
}

/** Offers the case to the nearest free rescuer. False when nobody covers that place. */
async function offerToNearest(ctx: AdminAuthContext, caseId: string, reportId: string): Promise<boolean> {
  const { data: report, error } = await ctx.asUser
    .from('animal_reports')
    .select('lat, lng, species')
    .eq('id', reportId)
    .single();
  if (error) throw error;
  const [nearest] = await findNearbyRescuers(ctx.asUser, report);
  if (!nearest) return false;
  await offerCase(ctx, caseId, nearest.rescuer_id);
  return true;
}

/** Accepts or dismisses a report, or sends an accepted case to the rescuer an admin chose. */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if (ctx instanceof NextResponse) return ctx;

  const parsed = adminRescueSchema.safeParse(await readJsonObject(req));
  if (!parsed.success) return badRequest('Invalid rescue details.');

  // Everything runs as the admin, so the database checks their rights again
  try {
    if ('caseId' in parsed.data) {
      await offerCase(ctx, parsed.data.caseId, parsed.data.rescuerId);
      return NextResponse.json({ sent: true });
    }
    const caseId = await reviewRescueReport(ctx.asUser, parsed.data);
    if (!caseId) return NextResponse.json({ sent: false });
    // The report is accepted by now. If no one can be asked, the admin chooses someone later.
    const sent = await offerToNearest(ctx, caseId, parsed.data.reportId).catch((err) => {
      console.error('The case was not offered to a rescuer', err);
      return false;
    });
    return NextResponse.json({ sent });
  } catch (error) {
    return serverError('admin rescue', error);
  }
}
