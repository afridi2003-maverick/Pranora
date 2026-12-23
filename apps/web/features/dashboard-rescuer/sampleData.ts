import type {
  ActiveRescueCase,
  RescueAssignmentWithReport,
  RescueCaseWithReport,
  RescuerTotals,
} from '@pranora/api';
import { MOCK_ASSIGNMENTS } from '../rescue';

// Shown only in demo mode; signed-in people always see their own data.

export const SAMPLE_TOTALS: RescuerTotals = { active: 1, finished: 1, declined: 0 };

const withStatus = (status: 'offered' | 'accepted') =>
  MOCK_ASSIGNMENTS.filter((item) => item.assignment.status === status);

/** As in real use, an offer comes without the reporter's phone number. */
export const sampleOffers = (): RescueAssignmentWithReport[] =>
  withStatus('offered').map((item) => ({ ...item, report: { ...item.report, contact_phone: null } }));

export const sampleActive = (): ActiveRescueCase[] =>
  withStatus('accepted').map(({ rescueCase, report }) => ({ rescueCase, report, lastUpdate: null }));

export const sampleFinished = (): RescueCaseWithReport[] =>
  withStatus('accepted').map(({ rescueCase, report }) => ({
    rescueCase: { ...rescueCase, id: 'demo-finished', status: 'closed', outcome: 'sent_to_shelter' },
    report: { ...report, status: 'closed', species: 'dog', photos: [] },
  }));
