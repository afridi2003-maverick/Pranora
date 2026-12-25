import type { DoctorVisit } from './doctor';

const DOCTOR_PROVIDER_TYPES = ['vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet'];

/** Whether a business of this type is run by doctors, and so belongs on the doctor dashboard. */
export function isDoctorProviderType(type: string | null | undefined): boolean {
  return DOCTOR_PROVIDER_TYPES.includes(type ?? '');
}

/**
 * Which of a person's businesses (oldest first) a page is about. Shop pages use the pet shop.
 * Doctor pages use the clinic, or another business that takes bookings, but never the shop.
 */
export function pickBusiness<T extends { type: string }>(
  businesses: T[],
  kind: 'clinic' | 'shop'
): T | null {
  const isShop = (b: T) => b.type === 'pet_shop';
  if (kind === 'shop') return businesses.find(isShop) ?? null;
  return (
    businesses.find((b) => isDoctorProviderType(b.type)) ?? businesses.find((b) => !isShop(b)) ?? null
  );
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

/** A call opens 10 minutes before the visit and closes an hour after it was due to start. */
export function canJoinVisitCall(
  visit: Pick<DoctorVisit, 'type' | 'status' | 'startsAt'>,
  now: number = Date.now()
): boolean {
  if (visit.type !== 'online' || !visit.startsAt) return false;
  if (visit.status !== 'confirmed' && visit.status !== 'in_progress') return false;
  const start = new Date(visit.startsAt).getTime();
  return now >= start - JOIN_BEFORE_MS && now <= start + JOIN_AFTER_MS;
}
