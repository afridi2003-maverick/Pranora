import type { CallType } from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';

/** A call belongs to an online consultation or to an online booking. */
export type CallTarget = { consultationId: string } | { bookingId: string };

export interface CallInfo {
  role: 'owner' | 'vet';
  callType: CallType;
  scheduledAt: string | null;
  ownerName: string | null;
  vetNameBn: string | null;
  vetNameEn: string | null;
  petName: string | null;
  state: 'open' | 'early' | 'over' | 'not_confirmed';
  /** The other person is in the room now. */
  otherWaiting?: boolean;
}

const targetArgs = (target: CallTarget) =>
  'consultationId' in target
    ? { p_consultation_id: target.consultationId }
    : { p_booking_id: target.bookingId };

async function callRpc<T>(
  client: TypedSupabaseClient,
  name: string,
  args: Record<string, unknown>
): Promise<T> {
  const { data, error } = await (client as any).rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** Who the call is with and whether it is open. Fails for anyone outside the visit. */
export function getCallInfo(client: TypedSupabaseClient, target: CallTarget) {
  return callRpc<CallInfo>(client, 'get_call_info', targetArgs(target));
}

/** Enters the room, and tells the other person when they are not there yet. */
export function joinCall(client: TypedSupabaseClient, target: CallTarget) {
  return callRpc<CallInfo & { sessionId: string }>(client, 'join_call', targetArgs(target));
}

/** Says that this person is still in the room. Without it the room counts them as gone after 90 seconds. */
export function touchCall(client: TypedSupabaseClient, sessionId: string) {
  return callRpc<null>(client, 'touch_call', { p_call_session_id: sessionId });
}

/** Leaves the room. Only the vet can also finish the consultation. */
export function leaveCall(client: TypedSupabaseClient, sessionId: string, finish = false) {
  return callRpc<null>(client, 'leave_call', { p_call_session_id: sessionId, p_finish: finish });
}
