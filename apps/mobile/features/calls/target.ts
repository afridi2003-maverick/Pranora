import type { CallTarget } from '@pranora/api';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The call an address names: ?consult=<id> or ?booking=<id>. Null when it names none. */
export function readCallTarget(params: { consult?: string | string[]; booking?: string | string[] }): CallTarget | null {
  const { consult, booking } = params;
  if (typeof consult === 'string' && UUID.test(consult)) return { consultationId: consult };
  if (typeof booking === 'string' && UUID.test(booking)) return { bookingId: booking };
  return null;
}
