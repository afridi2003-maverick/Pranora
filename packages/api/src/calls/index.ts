export type {
  CallType,
  CallStatus,
  InitiateCallInput,
  EndCallInput,
  CallHistoryFilter,
  RecordingConsentInput,
  RecordingStatus,
} from '@pranora/validation';
export {
  CallTypeSchema,
  CallStatusSchema,
  RecordingStatusSchema,
} from '@pranora/validation';

import {
  initiateCallSchema,
  endCallSchema,
  callHistoryFilterSchema,
  recordingConsentSchema,
} from '@pranora/validation';
import type {
  CallType,
  CallStatus,
  InitiateCallInput,
  EndCallInput,
  CallHistoryFilter,
  RecordingConsentInput,
  RecordingStatus,
} from '@pranora/validation';
import type { TypedSupabaseClient } from '../client';

export * from './room';
export * from './callConnection';

// ─── Shapes ───────────────────────────────────────────────────────────────────

export interface CallParticipant {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  role: 'owner' | 'vet';
}

export interface CallSession {
  id: string;
  bookingId: string;
  callType: CallType;
  status: CallStatus;
  roomName: string;
  token: string;
  initiatedByUserId: string;
  participants: CallParticipant[];
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
  createdAt: string;
}

export interface CallHistoryItem {
  id: string;
  bookingId: string | null;
  callType: CallType;
  status: CallStatus;
  roomName: string;
  otherParticipantName: string;
  otherNameBn?: string | null;
  otherNameEn?: string | null;
  otherParticipantAvatarUrl?: string;
  durationSeconds?: number;
  startedAt?: string;
  createdAt: string;
}

export interface RecordingConsentState {
  callSessionId: string;
  ownerConsented: boolean;
  vetConsented: boolean;
  recordingStatus: RecordingStatus;
  recordingUrl?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeRoomName(bookingId: string, callType: CallType): string {
  return `pranora-${callType}-${bookingId.slice(0, 8)}`;
}

async function getAuthenticatedUserId(
  client: TypedSupabaseClient | null | undefined
): Promise<string | null> {
  if (!client) return null;
  try {
    const { data } = await client.auth.getUser();
    return data?.user?.id ?? null;
  } catch {
    return null;
  }
}

// ─── Initiate Call ────────────────────────────────────────────────────────────

export async function initiateCall(
  client: TypedSupabaseClient,
  input: InitiateCallInput
): Promise<CallSession> {
  const parsed = initiateCallSchema.parse(input);
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    const { data, error } = await (
      client.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: any; error: { message: string } | null }>
    )('initiate_call', {
      p_booking_id: parsed.booking_id,
      p_call_type: parsed.call_type,
    });

    if (error) {
      throw new Error(`Failed to initiate call: ${error.message}`);
    }
    if (data) {
      return {
        id: data.id,
        bookingId: data.booking_id,
        callType: data.call_type,
        status: data.status,
        roomName: data.room_name,
        token: `tok-${data.id}`,
        initiatedByUserId: data.initiated_by_user_id,
        participants: [],
        startedAt: data.started_at ?? undefined,
        createdAt: data.created_at,
      };
    }
  }

  return {
    id: `cs-${Date.now()}`,
    bookingId: parsed.booking_id,
    callType: parsed.call_type,
    status: 'pending',
    roomName: makeRoomName(parsed.booking_id, parsed.call_type),
    token: `tok-${Date.now()}`,
    initiatedByUserId: 'demo-user',
    participants: [],
    createdAt: new Date().toISOString(),
  };
}

// ─── End Call ─────────────────────────────────────────────────────────────────

export async function endCall(
  client: TypedSupabaseClient,
  input: EndCallInput
): Promise<void> {
  const parsed = endCallSchema.parse(input);
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    const { error } = await (
      client.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: any; error: { message: string } | null }>
    )('end_call', {
      p_call_session_id: parsed.call_session_id,
      p_duration_seconds: parsed.duration_seconds ?? null,
    });

    if (error) {
      throw new Error(`Failed to end call: ${error.message}`);
    }
  }
}

// ─── Get Call Session ─────────────────────────────────────────────────────────

export async function getCallSession(
  client: TypedSupabaseClient,
  callSessionId: string
): Promise<CallSession> {
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    const { data, error } = await (client as any)
      .from('call_sessions')
      .select('*')
      .eq('id', callSessionId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch call session: ${error.message}`);
    }
    if (data) {
      return {
        id: data.id,
        bookingId: data.booking_id,
        callType: data.call_type,
        status: data.status,
        roomName: data.room_name,
        token: `tok-${data.id}`,
        initiatedByUserId: data.initiated_by_user_id,
        participants: [],
        startedAt: data.started_at ?? undefined,
        endedAt: data.ended_at ?? undefined,
        durationSeconds: data.duration_seconds ?? undefined,
        createdAt: data.created_at,
      };
    }
  }

  return {
    id: callSessionId,
    bookingId: '550e8400-e29b-41d4-a716-446655440001',
    callType: 'audio',
    status: 'active',
    roomName: 'pranora-audio-550e8400',
    token: 'tok-mock',
    initiatedByUserId: 'demo-user',
    participants: [
      { userId: 'demo-owner', displayName: 'Pet Owner', role: 'owner' },
      { userId: 'demo-vet', displayName: 'Dr. Sumaiya', role: 'vet' },
    ],
    startedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
}

// ─── Get Call History ─────────────────────────────────────────────────────────

export async function getCallHistory(
  client: TypedSupabaseClient,
  filter: CallHistoryFilter
): Promise<CallHistoryItem[]> {
  const parsed = callHistoryFilterSchema.parse(filter);
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    let query = (client as any)
      .from('call_sessions')
      .select(
        `id, booking_id, call_type, status, room_name, duration_seconds, started_at, created_at,
         owner_user_id, consultation:online_consultations!call_sessions_consultation_id_fkey(
           vet:vets(full_name_bn, full_name_en), pet:pets(name))`
      )
      .order('created_at', { ascending: false })
      .order('id')
      .range(parsed.offset, parsed.offset + parsed.limit - 1);

    if (parsed.call_type) query = query.eq('call_type', parsed.call_type);
    if (parsed.status) query = query.eq('status', parsed.status);

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to load call history: ${error.message}`);
    }
    return (data ?? []).map((row: any) => ({
      id: row.id,
      bookingId: row.booking_id,
      callType: row.call_type,
      status: row.status,
      roomName: row.room_name,
      // The owner sees the vet, and the vet sees which patient it was
      otherParticipantName:
        row.owner_user_id === userId ? '' : (row.consultation?.pet?.name ?? ''),
      otherNameBn: row.owner_user_id === userId ? row.consultation?.vet?.full_name_bn : null,
      otherNameEn: row.owner_user_id === userId ? row.consultation?.vet?.full_name_en : null,
      durationSeconds: row.duration_seconds ?? undefined,
      startedAt: row.started_at ?? undefined,
      createdAt: row.created_at,
    }));
  }

  return sampleCallHistory(parsed);
}

/** Example calls for the demo. */
export function sampleCallHistory(
  parsed: Pick<CallHistoryFilter, 'call_type' | 'status'>
): CallHistoryItem[] {
  const items: CallHistoryItem[] = [
    {
      id: 'ch-001',
      bookingId: '550e8400-e29b-41d4-a716-446655440001',
      callType: 'audio',
      status: 'ended',
      roomName: 'pranora-audio-550e8400',
      otherParticipantName: 'Dr. Sumaiya Akter',
      durationSeconds: 480,
      startedAt: new Date(Date.now() - 86400000).toISOString(),
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'ch-002',
      bookingId: '550e8400-e29b-41d4-a716-446655440002',
      callType: 'video',
      status: 'ended',
      roomName: 'pranora-video-550e8400',
      otherParticipantName: 'Dr. Mahbub Rahman',
      durationSeconds: 1200,
      startedAt: new Date(Date.now() - 172800000).toISOString(),
      createdAt: new Date(Date.now() - 172800000).toISOString(),
    },
    {
      id: 'ch-003',
      bookingId: '550e8400-e29b-41d4-a716-446655440003',
      callType: 'audio',
      status: 'missed',
      roomName: 'pranora-audio-550e8400',
      otherParticipantName: 'Dr. Nasrin Sultana',
      createdAt: new Date(Date.now() - 259200000).toISOString(),
    },
  ];

  return items.filter((item) => {
    if (parsed.call_type && item.callType !== parsed.call_type) return false;
    if (parsed.status && item.status !== parsed.status) return false;
    return true;
  });
}

// ─── Call Recording Mutual Consent (CALL-4) ───────────────────────────────────

export async function getRecordingConsentState(
  client: TypedSupabaseClient,
  callSessionId: string
): Promise<RecordingConsentState> {
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    const [{ data: consents, error: cErr }, { data: session }] = await Promise.all([
      (client as any)
        .from('call_recording_consents')
        .select('participant_role, consented')
        .eq('call_session_id', callSessionId),
      (client as any)
        .from('call_sessions')
        .select('recording_status, recording_url')
        .eq('id', callSessionId)
        .maybeSingle(),
    ]);

    if (cErr) {
      throw new Error(`Failed to fetch recording consent: ${cErr.message}`);
    }

    const ownerConsented = Boolean(
      consents?.some((c: any) => c.participant_role === 'owner' && c.consented)
    );
    const vetConsented = Boolean(
      consents?.some((c: any) => c.participant_role === 'vet' && c.consented)
    );

    return {
      callSessionId,
      ownerConsented,
      vetConsented,
      recordingStatus:
        session?.recording_status ??
        (ownerConsented && vetConsented
          ? 'recording'
          : ownerConsented || vetConsented
            ? 'pending_consent'
            : 'off'),
      recordingUrl: session?.recording_url ?? undefined,
    };
  }

  return {
    callSessionId,
    ownerConsented: false,
    vetConsented: true,
    recordingStatus: 'pending_consent',
  };
}

export async function setRecordingConsent(
  client: TypedSupabaseClient,
  input: RecordingConsentInput,
  currentState?: { ownerConsented: boolean; vetConsented: boolean }
): Promise<RecordingConsentState> {
  const parsed = recordingConsentSchema.parse(input);
  const role = parsed.role ?? 'owner';
  const userId = await getAuthenticatedUserId(client);

  if (userId) {
    const { error } = await (
      client.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: any; error: { message: string } | null }>
    )('set_call_recording_consent', {
      p_call_session_id: parsed.call_session_id,
      p_consented: parsed.consented,
      p_role: role,
    });

    if (error) {
      throw new Error(`Failed to update recording consent: ${error.message}`);
    }

    return getRecordingConsentState(client, parsed.call_session_id);
  }

  const ownerConsented =
    role === 'owner' ? parsed.consented : (currentState?.ownerConsented ?? false);
  const vetConsented =
    role === 'vet' ? parsed.consented : (currentState?.vetConsented ?? true);

  let recordingStatus: RecordingStatus = 'off';
  if (ownerConsented && vetConsented) {
    recordingStatus = 'recording';
  } else if (ownerConsented || vetConsented) {
    recordingStatus = 'pending_consent';
  }

  return {
    callSessionId: parsed.call_session_id,
    ownerConsented,
    vetConsented,
    recordingStatus,
  };
}
