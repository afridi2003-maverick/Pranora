import type { AcceptedRescue } from './rescue';

/** Where an accepted case stands: waiting for a rescuer, for their answer, being worked on, or over. */
export type CaseProgress = 'no_rescuer' | 'waiting' | 'accepted' | 'finished';

export function caseProgress({ status, offer }: Pick<AcceptedRescue, 'status' | 'offer'>): CaseProgress {
  if (['closed', 'rejected', 'duplicate'].includes(status)) return 'finished';
  if (status === 'rescue_in_progress' || offer?.status === 'accepted') return 'accepted';
  return offer?.status === 'offered' ? 'waiting' : 'no_rescuer';
}
