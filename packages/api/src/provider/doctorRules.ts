import type { DoctorVisit } from './doctor';

export const DOCTOR_PROVIDER_TYPES = ['vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet'];

/** Whether a business of this type is run by doctors, and so belongs on the doctor dashboard. */
export function isDoctorProviderType(type: string | null | undefined): boolean {
  return DOCTOR_PROVIDER_TYPES.includes(type ?? '');
}

/**
 * The businesses (oldest first) a page can be about. Shop pages use pet shops. Doctor pages use
 * clinics, then other businesses that take bookings, but never a shop.
 */
export function businessesFor<T extends { type: string }>(
  businesses: T[],
  kind: 'clinic' | 'shop'
): T[] {
  if (kind === 'shop') return businesses.filter((b) => b.type === 'pet_shop');
  const bookable = businesses.filter((b) => b.type !== 'pet_shop');
  return [
    ...bookable.filter((b) => isDoctorProviderType(b.type)),
    ...bookable.filter((b) => !isDoctorProviderType(b.type)),
  ];
}

/** The business the person chose, or the first one when they chose none. */
export function pickBusiness<T extends { type: string; id: string }>(
  businesses: T[],
  kind: 'clinic' | 'shop',
  chosenId?: string | null
): T | null {
  const options = businessesFor(businesses, kind);
  return options.find((b) => b.id === chosenId) ?? options[0] ?? null;
}

export interface Page<T> {
  items: T[];
  hasMore: boolean;
}

/** Reads one row more than a page needs, to know whether another page follows. */
export function toPage<T>(rows: T[], pageSize: number): Page<T> {
  return { items: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

const JOIN_BEFORE_MS = 10 * 60_000;
const JOIN_AFTER_MS = 60 * 60_000;

/**
 * Whether the vet can accept a request, as accept_consultation decides it. Until half an hour after
 * its time, but not while the owner is paying online: 'paying' means it opens at onlinePaymentUntil,
 * unless the money arrives first.
 */
export function consultAcceptState(
  consult: { status: string; scheduledAt: string; onlinePaymentUntil?: string | null },
  now: number = Date.now()
): 'open' | 'paying' | 'closed' {
  const lastMoment = new Date(consult.scheduledAt).getTime() + 30 * 60_000;
  if (consult.status !== 'pending_payment' || now > lastMoment) return 'closed';
  const heldUntil = consult.onlinePaymentUntil ? new Date(consult.onlinePaymentUntil).getTime() : 0;
  if (heldUntil <= now) return 'open';
  return heldUntil <= lastMoment ? 'paying' : 'closed';
}

/** A call opens 10 minutes before the visit and closes an hour after it was due to start. */
export function canJoinVisitCall(
  visit: Pick<DoctorVisit, 'type' | 'status'> & { startsAt?: string | null },
  now: number = Date.now()
): boolean {
  if (visit.type !== 'online' || !visit.startsAt) return false;
  if (visit.status !== 'confirmed' && visit.status !== 'in_progress') return false;
  const start = new Date(visit.startsAt).getTime();
  return now >= start - JOIN_BEFORE_MS && now <= start + JOIN_AFTER_MS;
}
