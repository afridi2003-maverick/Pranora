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
  /** The rescuer asked last, whatever they answered. */
  offer: {
    status: 'offered' | 'accepted' | 'declined' | 'withdrawn';
    decline_reason: string | null;
    created_at: string;
    responded_at: string | null;
    rescuer_name: string | null;
    rescuer_phone: string | null;
  } | null;
}

function toReport({ profiles, cases: _cases, ...row }: any) {
  return {
    ...row,
    photos: row.photos ?? [],
    reporter_name: profiles?.full_name ?? null,
    reporter_phone: profiles?.phone ?? null,
  };
}

/** Reports nobody has decided on yet, most urgent first. */
export async function listWaitingRescueReports(
  client: TypedSupabaseClient
): Promise<UrgentRescueReportItem[]> {
  const { data, error } = await (client as any)
    .from('animal_reports')
    .select(`${REPORT}, ${REPORTER}, cases:rescue_cases(id)`)
    .in('status', ['submitted', 'under_review'])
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
      `id, status, outcome, updated_at,
       report:animal_reports!rescue_cases_report_id_fkey(${REPORT}, lat, lng, ${REPORTER}),
       offers:rescue_assignments(status, decline_reason, created_at, responded_at,
         rescuer:profiles!rescue_assignments_rescuer_id_fkey(full_name, phone))`
    )
    .order('updated_at', { ascending: false })
    .order('created_at', { referencedTable: 'offers', ascending: false })
    .limit(1, { referencedTable: 'offers' })
    .limit(LIMIT);
  if (error) throw error;
  return (data ?? []).flatMap(({ report, offers, ...row }: any) => {
    if (!report) return [];
    const { rescuer, ...offer } = offers?.[0] ?? {};
    return [
      {
        ...row,
        report: toReport(report),
        offer: offer.status
          ? { ...offer, rescuer_name: rescuer?.full_name ?? null, rescuer_phone: rescuer?.phone ?? null }
          : null,
      },
    ];
  });
}
