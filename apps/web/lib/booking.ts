/** Clinics work in Dhaka time, whatever the visitor's device is set to. */
const DHAKA = 'Asia/Dhaka';

export const toDhakaDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: DHAKA });

export const formatTime = (iso: string, isBangla: boolean) =>
  new Date(iso).toLocaleTimeString(isBangla ? 'bn-BD' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: DHAKA,
  });

/** "25 Dec", for places too small for the full date. */
export const formatDay = (iso: string, isBangla: boolean) =>
  new Date(iso).toLocaleDateString(isBangla ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: DHAKA,
  });

export const formatDateTime = (iso: string | null | undefined, isBangla: boolean) =>
  iso
    ? new Date(iso).toLocaleString(isBangla ? 'bn-BD' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: DHAKA,
      })
    : '—';

/** Turns a database error into a key under `booking:errors`. */
export function bookingErrorKey(err: unknown, fallback = 'bookingFailed'): string {
  const message = err instanceof Error ? err.message : '';
  if (/not available|no longer available|already booked|serials for this session/i.test(message)) return 'slotTaken';
  if (/closed on the selected date/i.test(message)) return 'closed';
  if (/not accepting bookings/i.test(message)) return 'notAccepting';
  if (/suspended or blocked/i.test(message)) return 'blocked';
  if (/cut-?off/i.test(message)) return 'cutoffPassed';
  if (/authentication required|permission denied|jwt/i.test(message)) return 'signIn';
  return fallback;
}
