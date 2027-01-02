import type { AcceptedRescue } from './rescue';

/** Where an accepted case stands: waiting for someone in range, for an answer, being worked on, or over. */
export type CaseProgress = 'no_rescuer' | 'waiting' | 'accepted' | 'finished';

export function caseProgress({
  status,
  rescuer,
  waiting,
}: Pick<AcceptedRescue, 'status' | 'rescuer' | 'waiting'>): CaseProgress {
  if (['closed', 'rejected', 'duplicate'].includes(status)) return 'finished';
  if (status === 'rescue_in_progress' || rescuer) return 'accepted';
  return waiting > 0 ? 'waiting' : 'no_rescuer';
}
