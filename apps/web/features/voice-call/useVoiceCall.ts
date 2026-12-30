'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '@/hooks/useSession';
import { CallMediaError, openCallMedia } from '../calls/callMedia';
import { costInDollars, type CallUsage } from './callCost';

export const CALL_LIMIT_SECONDS = 300;

export type CallStatus = 'idle' | 'connecting' | 'live' | 'ended';
export type CallProblem =
  'denied' | 'noDevice' | 'busy' | 'unsupported' | 'limit' | 'off' | 'failed' | 'lost' | 'sound';

export interface CallLine {
  id: string;
  who: 'user' | 'model';
  text: string;
}

interface LiveEvent {
  event_type?: string;
  transcript_id?: string;
  source?: string;
  transcription_type?: string;
  text?: string;
  usage?: CallUsage;
  error?: { code?: string | number; message?: string };
}

class CallFailure extends Error {
  constructor(
    readonly problem: CallProblem,
    readonly detail = ''
  ) {
    super(problem);
  }
}

/** The offer is sent once, so it must already hold every address of this browser. */
function addressesFound(peer: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (peer.iceGatheringState === 'complete') return resolve();
    const timer = setTimeout(resolve, 3_000);
    peer.addEventListener('icegatheringstatechange', () => {
      if (peer.iceGatheringState !== 'complete') return;
      clearTimeout(timer);
      resolve();
    });
  });
}

/** One voice call at a time between this browser and the AI. */
export function useVoiceCall(audioRef: React.RefObject<HTMLAudioElement>, url: string) {
  const { authFetch } = useSession();
  const [status, setStatus] = useState<CallStatus>('idle');
  const [problem, setProblem] = useState<CallProblem | null>(null);
  const [detail, setDetail] = useState('');
  const [lines, setLines] = useState<CallLine[]>([]);
  const [dollars, setDollars] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  /** Closes everything the current call has open. */
  const closeRef = useRef<(() => void) | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const end = useCallback((reason: CallProblem | null = null) => {
    if (!closeRef.current) return;
    closeRef.current();
    closeRef.current = null;
    setStatus('ended');
    if (reason) setProblem(reason);
  }, []);

  useEffect(
    () => () => {
      closeRef.current?.();
      closeRef.current = null;
    },
    []
  );

  useEffect(() => {
    if (status !== 'live') return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(Math.min(passed, CALL_LIMIT_SECONDS));
      if (passed >= CALL_LIMIT_SECONDS) end();
    }, 500);
    return () => clearInterval(timer);
  }, [status, end]);

  /** `details` go to the server with the call. */
  const start = async (details: object = {}) => {
    if (closeRef.current) return;
    setStatus('connecting');
    setProblem(null);
    setDetail('');
    setLines([]);
    setDollars(null);
    setSeconds(0);
    setIsMuted(false);

    let peer: RTCPeerConnection | null = null;
    let events: RTCDataChannel | null = null;
    let stream: MediaStream | null = null;
    let isClosed = false;
    const close = () => {
      isClosed = true;
      stream?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const connection = peer;
      if (events?.readyState === 'open') {
        // Leaves a moment to tell Google that the call is over, so that it does not stay open there
        events.send(JSON.stringify({ event_type: 'interaction.complete' }));
        setTimeout(() => connection?.close(), 1_000);
      } else connection?.close();
      if (audioRef.current) audioRef.current.srcObject = null;
    };
    closeRef.current = close;

    const onEvent = (event: LiveEvent) => {
      if (isClosed) return;
      const { event_type: type, transcript_id: id, text } = event;
      if (type === 'output.transcript.start' && id) {
        const who = event.source === 'user' ? 'user' : 'model';
        setLines((old) => (old.some((line) => line.id === id) ? old : [...old, { id, who, text: '' }]));
      } else if (type === 'output.transcript.delta' && event.transcription_type !== 'interim' && text) {
        setLines((old) => old.map((line) => (line.id === id ? { ...line, text: line.text + text } : line)));
      } else if (type === 'usage_update' && event.usage) {
        const cost = costInDollars(event.usage);
        setDollars((old) => (old ?? 0) + cost);
      } else if (type === 'interaction.completed' || type === 'interaction.cancelled') {
        end();
      } else if (type === 'error' || type === 'interaction.requires_reconnection') {
        if (event.error) setDetail(`${event.error.code ?? ''} ${event.error.message ?? ''}`.trim().slice(0, 200));
        end('lost');
      }
    };

    try {
      stream = await openCallMedia(false);
      if (isClosed) return stream.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;

      peer = new RTCPeerConnection();
      for (const track of stream.getAudioTracks()) peer.addTrack(track, stream);
      peer.addEventListener('track', ({ track, streams }) => {
        const audio = audioRef.current;
        if (isClosed || !audio) return;
        audio.srcObject = streams[0] ?? new MediaStream([track]);
        audio.play().catch(() => !isClosed && setProblem('sound'));
      });
      peer.addEventListener('connectionstatechange', () => {
        if (isClosed) return;
        if (peer?.connectionState === 'connected') setStatus('live');
        if (peer?.connectionState === 'failed') end('lost');
      });
      events = peer.createDataChannel('events');
      events.binaryType = 'arraybuffer';
      events.addEventListener('message', ({ data }: MessageEvent<string | ArrayBuffer>) => {
        try {
          onEvent(JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data)));
        } catch {
          console.error('[voice call] unreadable event');
        }
      });

      events.addEventListener('close', () => !isClosed && end('lost'));

      await peer.setLocalDescription(await peer.createOffer());
      await addressesFound(peer);
      if (isClosed) return;
      const res = await authFetch(url, {
        method: 'POST',
        body: JSON.stringify({ ...details, offer: peer.localDescription?.sdp }),
      });
      const body = await res.json().catch(() => ({}));
      if (isClosed) return;
      if (res.status === 429) throw new CallFailure('limit');
      if (res.status === 503) throw new CallFailure('off');
      if (!res.ok || !body.answer) throw new CallFailure('failed', body.reason ?? String(res.status));
      await peer.setRemoteDescription({ type: 'answer', sdp: body.answer });
    } catch (error) {
      if (isClosed) return;
      if (error instanceof CallFailure) setDetail(error.detail);
      else if (!(error instanceof CallMediaError)) console.error('[voice call]', error);
      if (error instanceof CallMediaError) end(error.key);
      else end(error instanceof CallFailure ? error.problem : 'failed');
    }
  };

  const toggleMute = () => {
    const muted = !isMuted;
    streamRef.current?.getAudioTracks().forEach((track) => (track.enabled = !muted));
    setIsMuted(muted);
  };

  return { status, problem, detail, lines, dollars, seconds, isMuted, start, end, toggleMute };
}
