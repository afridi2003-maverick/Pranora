import { toDhakaDate } from '../../lib/booking';
import type { BookingItem, VaccineItem } from './data';

export const isOverdue = (dueDate: string, now = new Date()) => dueDate < toDhakaDate(now);

export const canBePaid = (booking: BookingItem) =>
  ['pending', 'confirmed'].includes(booking.status) &&
  booking.payment_status !== 'paid' &&
  Number(booking.price) > 0;

/** Cash is paid at the visit, so only bookings meant to be paid online are waiting for money. */
export const isWaitingForPayment = (booking: BookingItem) =>
  canBePaid(booking) && booking.payment_method !== 'cash';

export function findAttention(bookings: BookingItem[], vaccines: VaccineItem[], now = new Date()) {
  const today = toDhakaDate(now);
  return {
    today: bookings.filter((b) => b.starts_at && toDhakaDate(new Date(b.starts_at)) === today),
    unpaid: bookings.filter(isWaitingForPayment),
    overdueVaccines: vaccines.filter((v) => isOverdue(v.due_date, now)).length,
  };
}
