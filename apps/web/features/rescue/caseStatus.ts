import type { RescueStatus } from '@pranora/types';

/** Translation key for each case status, under rescue:caseStatus. */
export const CASE_STATUS_KEY: Record<RescueStatus, string> = {
  submitted: 'submitted',
  under_review: 'underReview',
  assigned: 'assigned',
  rescue_in_progress: 'rescueInProgress',
  closed: 'closed',
  rejected: 'rejected',
  duplicate: 'duplicate',
};
