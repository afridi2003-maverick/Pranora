import { PermissionsAndroid, Platform, type Permission } from 'react-native';
import * as Crypto from 'expo-crypto';
import { mediaDevices, MediaStream, RTCPeerConnection } from 'react-native-webrtc';
import type { CallPlatform } from '@pranora/api';

export type MediaErrorKey = 'denied' | 'noDevice' | 'busy';

export class CallMediaError extends Error {
  readonly key: MediaErrorKey;
  constructor(key: MediaErrorKey) {
    super(key);
    this.key = key;
  }
}

/** The library follows the browser's types closely, but TypeScript sees two different classes. */
export const PHONE: CallPlatform = {
  createPeer: (config) =>
    new RTCPeerConnection(config as ConstructorParameters<typeof RTCPeerConnection>[0]) as unknown as globalThis.RTCPeerConnection,
  createId: () => Crypto.randomUUID(),
};

async function askPermissions(withCamera: boolean) {
  if (Platform.OS !== 'android') return; // iOS asks when the microphone or camera is opened
  const needed: Permission[] = ['android.permission.RECORD_AUDIO'];
  if (withCamera) needed.push('android.permission.CAMERA');
  // Only for a wireless headset, so a call goes on without it
  const optional: Permission[] =
    Number(Platform.Version) >= 31 ? ['android.permission.BLUETOOTH_CONNECT'] : [];
  const answers = await PermissionsAndroid.requestMultiple([...needed, ...optional]);
  if (needed.some((name) => answers[name] !== PermissionsAndroid.RESULTS.GRANTED)) {
    throw new CallMediaError('denied');
  }
}

/** Asks for permission, so call it from a tap. An audio call never touches the camera. */
export async function openCallMedia(withCamera: boolean): Promise<MediaStream> {
  await askPermissions(withCamera);
  let stream: MediaStream;
  try {
    stream = await mediaDevices.getUserMedia({
      audio: true,
      video: withCamera ? { facingMode: 'user', width: 1280, height: 720, frameRate: 30 } : false,
    });
  } catch (err) {
    const name = (err as { name?: string } | null)?.name;
    if (name === 'SecurityError' || name === 'NotAllowedError') throw new CallMediaError('denied');
    if (name === 'NotFoundError') throw new CallMediaError('noDevice');
    throw new CallMediaError('busy');
  }
  // iOS leaves out what was refused instead of failing
  if (!stream.getAudioTracks().length || (withCamera && !stream.getVideoTracks().length)) {
    closeCallMedia(stream);
    throw new CallMediaError('denied');
  }
  return stream;
}

/** Turns the microphone and camera off. stop() alone only pauses them in this library. */
export function closeCallMedia(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
  stream.release();
}
