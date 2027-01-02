import type { RescueOutcome, RescueStatus } from '@pranora/types';
import type { TypedSupabaseClient } from '../client';
import { sortByUrgency } from '../rescue/rescuerRules';
import type { UrgentRescueReportItem } from './index';

export * from './rescueProgress';

const REPORT = `id, reporter_id, kind, species, urgency, last_seen_at, contact_phone, description,
  photos, area_text, district_id, upazila_id, status, created_at`;
const REPORTER = 'profiles:reporter_id(full_name, phone)';

/** More than an admin works through in one sitting. */
const LIMIT = 100;

export interface AcceptedRescue {
  id: string;
  status: RescueStatus;
  outcome: RescueOutcome | null;
  updated_at: string;
  report: UrgentRescueReportItem & { lat: number | null; lng: number | null };
  /** Who has the case. */
  rescuer: { name: string | null; phone: string | null; accepted_at: string | null } | null;
  /** How many were asked and have not answered. */
  waiting: number;
  declined: number;
}

function toReport({ profiles, cases: _cases, ...row }: any) {
  return {
    ...row,
    photos: row.photos ?? [],
    reporter_name: profiles?.full_name ?? null,
    reporter_phone: profiles?.phone ?? null,
  };
}

/** Reports nobody has decided on yet, most urgent first. A notice of a lost pet asks for no rescue. */
export async function listWaitingRescueReports(
  client: TypedSupabaseClient
): Promise<UrgentRescueReportItem[]> {
  const { data, error } = await (client as any)
    .from('animal_reports')
    .select(`${REPORT}, ${REPORTER}, cases:rescue_cases(id)`)
    .in('status', ['submitted', 'under_review'])
    .neq('kind', 'lost')
    .order('urgency', { ascending: false })
    .order('created_at')
    .limit(LIMIT);
  if (error) throw error;
  // An accepted report is under review too, until a rescuer is asked. Only its case tells them apart.
  const waiting = (data ?? []).filter(({ cases }: any) => !(Array.isArray(cases) ? cases[0] : cases));
  return sortByUrgency<{ report: UrgentRescueReportItem }>(
    waiting.map((row: any) => ({ report: toReport(row) }))
  ).map(({ report }) => report);
}

/** Cases opened from accepted reports, latest change first. */
export async function listAcceptedRescues(client: TypedSupabaseClient): Promise<AcceptedRescue[]> {
  const { data, error } = await (client as any)
    .from('rescue_cases')
    .select(
      `id, status, outcome, updated_at, assigned_rescuer_id,
       report:animal_reports!rescue_cases_report_id_fkey(${REPORT}, lat, lng, ${REPORTER}),
       offers:rescue_assignments(status, responded_at,
         rescuer:profiles!rescue_assignments_rescuer_id_fkey(full_name, phone))`
    )
    .order('updated_at', { ascending: false })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).flatMap(({ report, offers, ...row }: any) => {
    // Lost pets used to become cases too. They are notices now, unless a rescuer is already on it
    if (!report || (report.kind === 'lost' && !row.assigned_rescuer_id)) return [];
    const count = (status: string) => offers.filter((offer: any) => offer.status === status).length;
    const taken = offers.find((offer: any) => offer.status === 'accepted');
    return [
      {
        ...row,
        report: toReport(report),
        rescuer: taken
          ? {
              name: taken.rescuer?.full_name ?? null,
              phone: taken.rescuer?.phone ?? null,
              accepted_at: taken.responded_at,
            }
          : null,
        waiting: count('offered'),
        declined: count('declined'),
      },
    ];
  });
}
