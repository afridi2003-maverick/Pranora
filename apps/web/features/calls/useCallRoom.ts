'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CallConnection,
  joinCall,
  leaveCall,
  type CallInfo,
  type CallPlatform,
  type CallTarget,
  type LinkState,
  type PeerMedia,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { CallMediaError, cameraOptions, openCallMedia, type MediaErrorKey } from './callMedia';

export type CallPhase = 'ready' | 'joining' | 'live' | 'left' | 'finished' | 'replaced';
export type CallErrorKey = MediaErrorKey | 'failed';

const BROWSER: CallPlatform = {
  createPeer: (config) => new RTCPeerConnection(config),
  createId: () => crypto.randomUUID(),
};

/** Joins, runs and leaves one call. The camera and microphone are on only while in the call. */
export function useCallRoom(target: CallTarget, info: CallInfo | null) {
  const { supabase, isDemo, isLive, authFetch } = useSession();
  const [phase, setPhase] = useState<CallPhase>('ready');
  const [link, setLink] = useState<LinkState>('waiting');
  const [error, setError] = useState<CallErrorKey | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [peerMedia, setPeerMedia] = useState<PeerMedia>({ mic: true, camera: true });
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(true);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [connectedAt, setConnectedAt] = useState<number | null>(null);

  const connection = useRef<CallConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const sessionId = useRef<string | null>(null);
  /** Goes up whenever a call starts or ends, so a slow step of an old call changes nothing. */
  const attempt = useRef(0);

  const release = useCallback((goodbye?: { finished: boolean }) => {
    attempt.current += 1;
    connection.current?.stop(goodbye);
    connection.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setConnectedAt(null);
  }, []);

  /** Best effort: the room also closes on its own later. */
  const recordLeaving = useCallback(() => {
    const id = sessionId.current;
    sessionId.current = null;
    if (id) leaveCall(supabase, id).catch((err) => console.error('[call] leave', err));
  }, [supabase]);

  // Leaving the page must turn the camera off and tell the other person
  useEffect(() => {
    const leavePage = () => connection.current?.stop({ finished: false });
    window.addEventListener('pagehide', leavePage);
    return () => {
      window.removeEventListener('pagehide', leavePage);
      release({ finished: false });
      recordLeaving();
    };
  }, [release, recordLeaving]);

  const join = async () => {
    if (!info) return;
    release();
    const mine = attempt.current;
    const isCurrent = () => attempt.current === mine;
    setError(null);
    setPhase('joining');
    setLink('waiting');

    try {
      const media = await openCallMedia(info.callType === 'video');
      if (!isCurrent()) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      const hasCamera = media.getVideoTracks().length > 0;
      stream.current = media;
      setLocalStream(media);
      setMic(true);
      setCamera(hasCamera);
      setFacing('user');
      setPeerMedia({ mic: true, camera: true });

      if (isLive) {
        const joined = await joinCall(supabase, target);
        const res = await authFetch('/api/calls/ice');
        // Without the list people on the same network can still connect
        const { iceServers = [] } = res.ok ? await res.json() : {};
        if (!isCurrent()) {
          leaveCall(supabase, joined.sessionId).catch(() => {});
          return;
        }
        sessionId.current = joined.sessionId;
        const call = new CallConnection({
          platform: BROWSER,
          client: supabase,
          sessionId: joined.sessionId,
          role: joined.role,
          stream: media,
          media: { mic: true, camera: hasCamera },
          iceServers,
          onLink: (state) => {
            setLink(state);
            if (state === 'connected') setConnectedAt((at) => at ?? Date.now());
          },
          onRemoteStream: setRemoteStream,
          onPeerMedia: setPeerMedia,
          onFinished: () => {
            sessionId.current = null;
            release();
            setPhase('finished');
          },
          onReplaced: () => {
            sessionId.current = null;
            release();
            setPhase('replaced');
          },
          onError: () => {
            release();
            recordLeaving();
            setError('failed');
            setPhase('ready');
          },
        });
        connection.current = call;
        await call.start();
      }
      if (isCurrent()) setPhase('live');
    } catch (err) {
      if (!isCurrent()) return;
      console.error('[call] join', err);
      release();
      recordLeaving();
      setError(err instanceof CallMediaError ? err.key : 'failed');
      setPhase('ready');
    }
  };

  const leave = () => {
    release({ finished: false });
    recordLeaving();
    setPhase('left');
  };

  /** Throws when the consultation could not be closed, and the call then goes on. */
  const finish = async () => {
    if (sessionId.current) await leaveCall(supabase, sessionId.current, true);
    sessionId.current = null;
    release({ finished: true });
    setPhase('finished');
  };

  const toggleMic = () => {
    const next = !mic;
    stream.current?.getAudioTracks().forEach((track) => (track.enabled = next));
    setMic(next);
    connection.current?.setMedia({ mic: next, camera });
  };

  const toggleCamera = () => {
    const next = !camera;
    stream.current?.getVideoTracks().forEach((track) => (track.enabled = next));
    setCamera(next);
    connection.current?.setMedia({ mic, camera: next });
  };

  const flipCamera = async () => {
    const current = stream.current;
    const old = current?.getVideoTracks()[0];
    if (!current || !old) return;
    const next = facing === 'user' ? 'environment' : 'user';
    const open = async (side: 'user' | 'environment') => {
      const fresh = await navigator.mediaDevices.getUserMedia({ video: cameraOptions(side) });
      return fresh.getVideoTracks()[0]!;
    };
    // Phones allow one camera at a time
    old.stop();
    let side = next as 'user' | 'environment';
    let track: MediaStreamTrack;
    try {
      track = await open(next);
    } catch (err) {
      console.error('[call] camera', err);
      side = facing;
      track = await open(facing);
    }
    if (stream.current !== current) {
      track.stop();
      return;
    }
    track.enabled = camera;
    current.removeTrack(old);
    current.addTrack(track);
    await connection.current?.replaceVideo(track);
    setFacing(side);
  };

  return {
    phase,
    link,
    error,
    isDemo,
    localStream,
    remoteStream,
    peerMedia,
    mic,
    camera,
    facing,
    connectedAt,
    hasCamera: (localStream?.getVideoTracks().length ?? 0) > 0,
    join,
    leave,
    finish,
    toggleMic,
    toggleCamera,
    flipCamera,
  };
}
