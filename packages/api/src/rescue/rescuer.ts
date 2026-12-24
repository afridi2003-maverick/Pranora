import type { TypedSupabaseClient } from '../client';
import { toPage, type Page } from '../provider/doctorRules';
import {
  getMyAssignmentsWithReports,
  type RescueAssignmentWithReport,
  type RescueCaseUpdateRow,
  type RescueCaseWithReport,
} from './index';
import { FINISHED_CASE_STATUSES, isOpenCase, sortByUrgency } from './rescuerRules';

// Reads for the rescuer dashboard. Row security gives a rescuer only their own cases.

const CASE_WITH_REPORT = '*, report:animal_reports!rescue_cases_report_id_fkey(*)';

/** Cases waiting for this rescuer's answer, most urgent first. */
export async function listRescueOffers(
  client: TypedSupabaseClient,
  rescuerId: string
): Promise<RescueAssignmentWithReport[]> {
  const offers = await getMyAssignmentsWithReports(client, rescuerId, 'offered');
  return sortByUrgency(offers.filter((offer) => isOpenCase(offer.rescueCase.status)));
}

export interface ActiveRescueCase extends RescueCaseWithReport {
  /** The newest entry on the case, by anyone working on it. */
  lastUpdate: Pick<RescueCaseUpdateRow, 'note' | 'created_at'> | null;
}

/** Far more than one person can work on at once. */
const ACTIVE_LIMIT = 100;

/** Cases this rescuer is working on, most urgent first. */
export async function listActiveRescueCases(
  client: TypedSupabaseClient,
  rescuerId: string
): Promise<ActiveRescueCase[]> {
  const { data, error } = await (client as any)
    .from('rescue_cases')
    .select(`${CASE_WITH_REPORT}, updates:rescue_case_updates(note, created_at)`)
    .eq('assigned_rescuer_id', rescuerId)
    .not('status', 'in', `(${FINISHED_CASE_STATUSES.join(',')})`)
    .order('created_at', { ascending: false })
    .order('created_at', { referencedTable: 'updates', ascending: false })
    .limit(1, { referencedTable: 'updates' })
    .limit(ACTIVE_LIMIT);
  if (error) throw error;

  return sortByUrgency(
    (data ?? []).flatMap(({ report, updates, ...rescueCase }: any) =>
      report ? [{ rescueCase, report, lastUpdate: updates?.[0] ?? null }] : []
    )
  );
}

/** Cases this rescuer worked on that are finished, latest first. */
export async function listFinishedRescueCases(
  client: TypedSupabaseClient,
  rescuerId: string,
  { page = 0, pageSize = 10 }: { page?: number; pageSize?: number } = {}
): Promise<Page<RescueCaseWithReport>> {
  const start = page * pageSize;
  const { data, error } = await (client as any)
    .from('rescue_cases')
    .select(CASE_WITH_REPORT)
    .eq('assigned_rescuer_id', rescuerId)
    .in('status', FINISHED_CASE_STATUSES)
    .order('updated_at', { ascending: false })
    .order('id')
    .range(start, start + pageSize);
  if (error) throw error;
  return toPage(
    (data ?? []).map(({ report, ...rescueCase }: any) => ({ rescueCase, report })),
    pageSize
  );
}

export interface RescuerTotals {
  active: number;
  finished: number;
  declined: number;
}

export async function getRescuerTotals(
  client: TypedSupabaseClient,
  rescuerId: string
): Promise<RescuerTotals> {
  const db = client as any;
  const mine = () =>
    db.from('rescue_cases').select('id', { count: 'exact', head: true }).eq('assigned_rescuer_id', rescuerId);
  const [active, finished, declined] = await Promise.all([
    mine().not('status', 'in', `(${FINISHED_CASE_STATUSES.join(',')})`),
    mine().in('status', FINISHED_CASE_STATUSES),
    db
      .from('rescue_assignments')
      .select('id', { count: 'exact', head: true })
      .eq('rescuer_id', rescuerId)
      .eq('status', 'declined'),
  ]);
  const error = active.error ?? finished.error ?? declined.error;
  if (error) throw error;
  return { active: active.count ?? 0, finished: finished.count ?? 0, declined: declined.count ?? 0 };
}
