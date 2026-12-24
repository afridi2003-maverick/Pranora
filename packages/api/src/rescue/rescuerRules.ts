import type { RescueStatus, UrgencyLevel } from '@pranora/types';

/** Statuses after which nothing more happens on a case. */
export const FINISHED_CASE_STATUSES: RescueStatus[] = ['closed', 'rejected', 'duplicate'];

export function isOpenCase(status: RescueStatus): boolean {
  return !FINISHED_CASE_STATUSES.includes(status);
}

const URGENCY_ORDER: UrgencyLevel[] = ['critical', 'high', 'medium', 'low'];

/** Most urgent first; among equals, the one waiting longest. */
export function sortByUrgency<T extends { report: { urgency: UrgencyLevel; created_at: string } }>(
  items: T[]
): T[] {
  return [...items].sort(
    (a, b) =>
      URGENCY_ORDER.indexOf(a.report.urgency) - URGENCY_ORDER.indexOf(b.report.urgency) ||
      Date.parse(a.report.created_at) - Date.parse(b.report.created_at)
  );
}
