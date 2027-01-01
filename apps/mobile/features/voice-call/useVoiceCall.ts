import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { MediaStream } from 'react-native-webrtc';
import { useSession } from '../../hooks/useSession';
import { setActiveCall } from '../../lib/activeCall';
import { setSpeaker, startCallAudio } from '../../lib/callAudio';
import {
  CallMediaError,
  closeCallMedia,
  openCallMedia,
  PHONE,
  type MediaErrorKey,
} from '../../lib/callMedia';
import { askForTurn, leaveLine, requestVoiceCall, type CallDetails } from '../../lib/voiceCall-api';

export const CALL_LIMIT_SECONDS = 300;
/** Without a working network the call library waits for ever and reports nothing. */
const CONNECT_LIMIT_MS = 20_000;
/** How often to ask for the turn. The server forgets a person after 30 seconds without a question. */
const ASK_EVERY_MS = 5_000;
const AWAKE = 'pranora-voice-call';

export type CallStatus = 'idle' | 'waiting' | 'connecting' | 'live' | 'ended';
export type CallProblem =
  MediaErrorKey | 'limit' | 'off' | 'failed' | 'lost' | 'background' | 'leftLine';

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
}

/** The app's JavaScript engine has no TextDecoder. */
function readEvent(data: string | ArrayBuffer | ArrayBufferView): LiveEvent {
  if (typeof data === 'string') return JSON.parse(data);
  const bytes = ArrayBuffer.isView(data)
    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
    : new Uint8Array(data);
  let escaped = '';
  bytes.forEach((byte) => (escaped += `%${byte.toString(16).padStart(2, '0')}`));
  return JSON.parse(decodeURIComponent(escaped));
}

/** The offer is sent once, so it must already hold every address of this phone. */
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

/**
 * Leaves a moment to tell Google that the call is over, so that it does not stay open there.
 * Not in the background: timers stop there, and the phone records until the connection is closed.
 */
function closePeer(peer: RTCPeerConnection) {
  if (AppState.currentState === 'background') return peer.close();
  const close = () => {
    clearTimeout(timer);
    listener.remove();
    peer.close();
  };
  const timer = setTimeout(close, 1_000);
  const listener = AppState.addEventListener(
    'change',
    (state) => state === 'background' && close()
  );
}

/** The same steps as useVoiceCall on the web. The microphone is on only during the call. */
export function useVoiceCall() {
  const { supabase } = useSession();
  const [status, setStatus] = useState<CallStatus>('idle');
  const [problem, setProblem] = useState<CallProblem | null>(null);
  const [lines, setLines] = useState<CallLine[]>([]);
  const [seconds, setSeconds] = useState(0);
  /** The person's number in the line, 1 for the next one. */
  const [place, setPlace] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(true);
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

  // Another screen on top, going back or signing out must turn the microphone off
  useFocusEffect(useCallback(() => () => end(), [end]));

  // In the background the app cannot ask for the turn, so the place would be lost without a word
  useEffect(() => {
    if (status !== 'waiting') return undefined;
    const listener = AppState.addEventListener(
      'change',
      (state) => state === 'background' && end('leftLine')
    );
    return () => listener.remove();
  }, [status, end]);

  useEffect(() => {
    if (status !== 'live') return undefined;
    // Left while it was connecting
    if (AppState.currentState === 'background') return end('background');
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(Math.min(passed, CALL_LIMIT_SECONDS));
      if (passed >= CALL_LIMIT_SECONDS) end();
    }, 500);
    // In the background the clock above stops, so the call would go on without a limit
    const listener = AppState.addEventListener(
      'change',
      (state) => state === 'background' && end('background')
    );
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [status, end]);

  const start = async (details: CallDetails) => {
    if (closeRef.current || !supabase) return;
    setStatus('waiting');
    setPlace(0);
    setProblem(null);
    setLines([]);
    setSeconds(0);
    setIsMuted(false);

    const call: {
      peer?: RTCPeerConnection;
      events?: RTCDataChannel;
      stream?: MediaStream;
      stopAudio?: () => void;
      isClosed: boolean;
    } = { isClosed: false };
    closeRef.current = () => {
      call.isClosed = true;
      void leaveLine(supabase);
      if (call.stream) closeCallMedia(call.stream);
      streamRef.current = null;
      call.stopAudio?.();
      setActiveCall(null);
      void deactivateKeepAwake(AWAKE).catch(() => undefined);
      if (call.events?.readyState === 'open') {
        call.events.send(JSON.stringify({ event_type: 'interaction.complete' }));
      }
      if (call.peer) closePeer(call.peer);
    };

    const onEvent = (event: LiveEvent) => {
      const { event_type: type, transcript_id: id, text } = event;
      if (type === 'output.transcript.start' && id) {
        const who = event.source === 'user' ? 'user' : 'model';
        setLines((old) =>
          old.some((line) => line.id === id) ? old : [...old, { id, who, text: '' }]
        );
      } else if (
        type === 'output.transcript.delta' &&
        event.transcription_type !== 'interim' &&
        text
      ) {
        setLines((old) =>
          old.map((line) => (line.id === id ? { ...line, text: line.text + text } : line))
        );
      } else if (type === 'interaction.completed' || type === 'interaction.cancelled') {
        end();
      } else if (type === 'error' || type === 'interaction.requires_reconnection') {
        end('lost');
      }
    };

    /** Returns when it is this person's turn, or when the call was given up. */
    const waitForTurn = async () => {
      let misses = 0;
      let hasWaited = false;
      while (!call.isClosed) {
        const answer = await askForTurn(supabase);
        // The question may have arrived after the goodbye
        if (call.isClosed) return void leaveLine(supabase);
        if ('problem' in answer) return end(answer.problem);
        if (answer.place === 0) {
          if (hasWaited) Vibration.vibrate(400);
          return setStatus('connecting');
        }
        if (answer.place !== null) {
          misses = 0;
          hasWaited = true;
          setPlace(answer.place);
        } else if (++misses === 3) return end('failed');
        await new Promise((resolve) => setTimeout(resolve, ASK_EVERY_MS));
      }
    };

    try {
      void activateKeepAwakeAsync(AWAKE).catch(() => undefined);
      await waitForTurn();
      if (call.isClosed) return;
      const stream = await openCallMedia(false);
      if (call.isClosed) return closeCallMedia(stream);
      call.stream = stream;
      streamRef.current = stream;
      setActiveCall(async () => end());
      // Through the speaker, so that the words on the screen can be read during the call
      call.stopAudio = startCallAudio(true, setIsSpeaker);

      const peer = PHONE.createPeer({});
      call.peer = peer;
      const media = stream as unknown as globalThis.MediaStream;
      for (const track of media.getAudioTracks()) peer.addTrack(track, media);
      peer.addEventListener('connectionstatechange', () => {
        if (call.isClosed) return;
        if (peer.connectionState === 'connected') setStatus('live');
        if (peer.connectionState === 'failed') end('lost');
      });
      const events = peer.createDataChannel('events');
      call.events = events;
      events.addEventListener('message', ({ data }: MessageEvent<string | ArrayBuffer>) => {
        if (call.isClosed) return;
        try {
          onEvent(readEvent(data));
        } catch {
          console.warn('[voice call] unreadable event');
        }
      });
      events.addEventListener('close', () => {
        if (!call.isClosed) end('lost');
      });

      await peer.setLocalDescription(await peer.createOffer({}));
      await addressesFound(peer);
      if (call.isClosed) return;
      const reply = await requestVoiceCall(supabase, peer.localDescription?.sdp ?? '', details);
      if (call.isClosed) return void leaveLine(supabase);
      if ('problem' in reply) return end(reply.problem);
      await peer.setRemoteDescription({ type: 'answer', sdp: reply.answer });
      setTimeout(() => {
        if (!call.isClosed && peer.connectionState !== 'connected') end('failed');
      }, CONNECT_LIMIT_MS);
    } catch (error) {
      if (!call.isClosed) end(error instanceof CallMediaError ? error.key : 'failed');
    }
  };

  const toggleMute = () => {
    const muted = !isMuted;
    streamRef.current?.getAudioTracks().forEach((track) => (track.enabled = !muted));
    setIsMuted(muted);
  };

  const toggleSpeaker = () => {
    const next = !isSpeaker;
    setIsSpeaker(next);
    setSpeaker(next).catch(() => setIsSpeaker(!next));
  };

  return {
    status,
    place,
    problem,
    lines,
    seconds,
    isMuted,
    isSpeaker,
    start,
    end,
    toggleMute,
    toggleSpeaker,
  };
}
