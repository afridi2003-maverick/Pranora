import type { DoctorOnlineConsult, DoctorPayment, DoctorVisit } from './doctor';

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

/** A finished consultation as a payment. Without an online payment the owner pays the vet directly. */
export function consultPayment(
  consult: Pick<DoctorOnlineConsult, 'id' | 'petName' | 'ownerName' | 'scheduledAt' | 'feeBdt' | 'paymentStatus'>
): DoctorPayment {
  return {
    id: consult.id,
    kind: 'online',
    petName: consult.petName,
    ownerName: consult.ownerName ?? null,
    at: consult.scheduledAt,
    amount: consult.feeBdt,
    isPaid: consult.paymentStatus === 'paid',
  };
}

/** Two sources write the same moment differently, so compare the moments and not the text. */
export function newestFirst(payments: DoctorPayment[]): DoctorPayment[] {
  const time = (p: DoctorPayment) => (p.at ? Date.parse(p.at) : 0);
  return [...payments].sort((a, b) => time(b) - time(a));
}

/** The money already received. Added up in paisa, so it stays exact. */
export function receivedTotal(payments: Pick<DoctorPayment, 'amount' | 'isPaid'>[]): number {
  return (
    payments.reduce((sum, p) => sum + (p.isPaid ? Math.round(p.amount * 100) : 0), 0) / 100
  );
}

const JOIN_BEFORE_MS = 10 * 60_000;
const JOIN_AFTER_MS = 60 * 60_000;

interface ConsultFee {
  status: string;
  paymentStatus: string;
  feeBdt: number;
}

/** The owner asked for a time but has not paid the fee, so the vet does not see the request yet. */
export function needsConsultAdvance(consult: ConsultFee): boolean {
  return (
    consult.status === 'pending_payment' && consult.paymentStatus === 'pending' && consult.feeBdt > 0
  );
}

/**
 * What the vet can answer to a paid request, as accept_consultation decides it. Half an hour after
 * its time it is 'late': it can only be declined, which sends the fee back.
 */
export function consultAcceptState(
  consult: ConsultFee & { scheduledAt: string },
  now: number = Date.now()
): 'open' | 'late' | 'closed' {
  if (consult.status !== 'pending_payment' || needsConsultAdvance(consult)) return 'closed';
  return now > new Date(consult.scheduledAt).getTime() + 30 * 60_000 ? 'late' : 'open';
}

/** The vet waits 15 minutes before closing a call nobody came to, as mark_consult_owner_absent decides it. */
export function canMarkConsultAbsent(
  consult: { status: string; scheduledAt: string },
  now: number = Date.now()
): boolean {
  return (
    consult.status === 'confirmed' && now >= new Date(consult.scheduledAt).getTime() + 15 * 60_000
  );
}

/** The text in dash-work:doctor.consultStatus. A missed call is stored as cancelled. */
export function consultStatusKey(consult: ConsultFee & { ownerAbsentAt?: string | null }): string {
  if (consult.ownerAbsentAt) return 'absent';
  return needsConsultAdvance(consult) ? 'unpaid' : consult.status;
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
