import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { MediaStream } from 'react-native-webrtc';
import {
  CallConnection,
  joinCall,
  leaveCall,
  type CallInfo,
  type CallTarget,
  type LinkState,
  type PeerMedia,
} from '@pranora/api';
import { useSession } from '../../hooks/useSession';
import { setActiveCall } from '../../lib/activeCall';
import { setSpeaker, startCallAudio } from '../../lib/callAudio';
import { CallMediaError, closeCallMedia, openCallMedia, PHONE, type MediaErrorKey } from '../../lib/callMedia';
import { fetchIceServers } from '../../lib/iceServers';

export type CallPhase = 'ready' | 'joining' | 'live' | 'left' | 'finished' | 'replaced';
export type CallErrorKey = MediaErrorKey | 'failed';

const AWAKE = 'pranora-call';

/** What RTCView needs. The key changes with every new picture, so an old frame never stays. */
export interface RemotePicture {
  url: string;
  key: number;
}

/** The same steps as useCallRoom on the web. The camera and microphone are on only while in the call. */
export function useCallRoom(target: CallTarget, info: CallInfo | null) {
  const { supabase } = useSession();
  const [phase, setPhase] = useState<CallPhase>('ready');
  const [link, setLink] = useState<LinkState>('waiting');
  const [error, setError] = useState<CallErrorKey | null>(null);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [remote, setRemote] = useState<RemotePicture | null>(null);
  const [peerMedia, setPeerMedia] = useState<PeerMedia>({ mic: true, camera: true });
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(true);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [speaker, setSpeakerOn] = useState(false);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);

  const connection = useRef<CallConnection | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const stopAudio = useRef<(() => void) | null>(null);
  const sessionId = useRef<string | null>(null);
  const pictures = useRef(0);
  /** What the person switched on, for the moment the app comes back from the background. */
  const wanted = useRef<PeerMedia>({ mic: true, camera: true });
  /** Goes up whenever a call starts or ends, so a slow step of an old call changes nothing. */
  const attempt = useRef(0);

  const release = useCallback((goodbye?: { finished: boolean }) => {
    attempt.current += 1;
    connection.current?.stop(goodbye);
    connection.current = null;
    if (stream.current) closeCallMedia(stream.current);
    stream.current = null;
    stopAudio.current?.();
    stopAudio.current = null;
    setActiveCall(null);
    void deactivateKeepAwake(AWAKE).catch(() => undefined);
    setLocalUrl(null);
    setRemote(null);
    setConnectedAt(null);
  }, []);

  /** Best effort: the room also closes on its own later. */
  const recordLeaving = useCallback(async () => {
    const id = sessionId.current;
    sessionId.current = null;
    if (id && supabase) await leaveCall(supabase, id).catch(() => undefined);
  }, [supabase]);

  const leave = useCallback(async () => {
    release({ finished: false });
    setPhase('left');
    await recordLeaving();
  }, [release, recordLeaving]);

  // Another screen on top, going back or signing out must turn the camera off
  useFocusEffect(
    useCallback(
      () => () => {
        setPhase((now) => (now === 'live' || now === 'joining' ? 'left' : now));
        release({ finished: false });
        void recordLeaving();
      },
      [release, recordLeaving]
    )
  );

  // A phone takes the camera away from an app in the background. The other side is told, so
  // they do not look at a frozen picture, and the camera starts again on the way back.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      const call = connection.current;
      const tracks = stream.current?.getVideoTracks() ?? [];
      if (!call || state === 'inactive') return;
      const media = { ...wanted.current, camera: state === 'active' && wanted.current.camera };
      tracks.forEach((track) => (track.enabled = media.camera));
      call.setMedia(media);
      if (state === 'active') call.refresh();
    });
    return () => listener.remove();
  }, []);

  const join = async () => {
    if (!info || !supabase) return;
    release();
    const mine = attempt.current;
    const isCurrent = () => attempt.current === mine;
    const isVideo = info.callType === 'video';
    setError(null);
    setPhase('joining');
    setLink('waiting');

    try {
      const media = await openCallMedia(isVideo);
      if (!isCurrent()) {
        closeCallMedia(media);
        return;
      }
      stream.current = media;
      wanted.current = { mic: true, camera: isVideo };
      setLocalUrl(isVideo ? media.toURL() : null);
      setMic(true);
      setCamera(isVideo);
      setFacing('user');
      setPeerMedia({ mic: true, camera: true });
      void activateKeepAwakeAsync(AWAKE).catch(() => undefined);

      const joined = await joinCall(supabase, target);
      const iceServers = await fetchIceServers(supabase);
      if (!isCurrent()) {
        leaveCall(supabase, joined.sessionId).catch(() => undefined);
        return;
      }
      sessionId.current = joined.sessionId;
      setActiveCall(leave);
      stopAudio.current = startCallAudio(isVideo, setSpeakerOn);

      const call = new CallConnection({
        platform: PHONE,
        client: supabase,
        sessionId: joined.sessionId,
        role: joined.role,
        stream: media as unknown as globalThis.MediaStream,
        media: wanted.current,
        iceServers,
        onLink: (state) => {
          setLink(state);
          if (state === 'connected') setConnectedAt((at) => at ?? Date.now());
        },
        onRemoteStream: (picture) =>
          setRemote(
            picture && { url: (picture as unknown as MediaStream).toURL(), key: ++pictures.current }
          ),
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
          void recordLeaving();
          setError('failed');
          setPhase('ready');
        },
      });
      connection.current = call;
      await call.start();
      if (isCurrent()) setPhase('live');
    } catch (err) {
      if (!isCurrent()) return;
      release();
      void recordLeaving();
      setError(err instanceof CallMediaError ? err.key : 'failed');
      setPhase('ready');
    }
  };

  /** Throws when the consultation could not be closed, and the call then goes on. */
  const finish = async () => {
    if (sessionId.current && supabase) await leaveCall(supabase, sessionId.current, true);
    sessionId.current = null;
    release({ finished: true });
    setPhase('finished');
  };

  const change = (media: PeerMedia) => {
    wanted.current = media;
    stream.current?.getAudioTracks().forEach((track) => (track.enabled = media.mic));
    stream.current?.getVideoTracks().forEach((track) => (track.enabled = media.camera));
    setMic(media.mic);
    setCamera(media.camera);
    connection.current?.setMedia(media);
  };

  const flipCamera = () => {
    const track = stream.current?.getVideoTracks()[0];
    if (!track) return;
    track._switchCamera();
    setFacing((side) => (side === 'user' ? 'environment' : 'user'));
  };

  const toggleSpeaker = () => {
    const next = !speaker;
    setSpeakerOn(next);
    setSpeaker(next).catch(() => setSpeakerOn(!next));
  };

  return {
    phase,
    link,
    error,
    localUrl,
    remote,
    peerMedia,
    mic,
    camera,
    facing,
    speaker,
    connectedAt,
    join,
    leave: () => void leave(),
    finish,
    toggleMic: () => change({ mic: !mic, camera }),
    toggleCamera: () => change({ mic, camera: !camera }),
    flipCamera,
    toggleSpeaker,
  };
}
