export type MediaErrorKey = 'denied' | 'noDevice' | 'busy' | 'unsupported';

export class CallMediaError extends Error {
  constructor(readonly key: MediaErrorKey) {
    super(key);
  }
}

const AUDIO: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true };

export const cameraOptions = (facing: 'user' | 'environment'): MediaTrackConstraints => ({
  facingMode: facing,
  width: { ideal: 1280 },
  height: { ideal: 720 },
});

/** Opens the microphone, and the camera when there is one. A call needs at least a microphone. */
export async function openCallMedia(withCamera: boolean): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
    throw new CallMediaError('unsupported');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: AUDIO,
      video: withCamera ? cameraOptions('user') : false,
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') throw new CallMediaError('denied');
    // Someone without a camera can still talk
    if (withCamera && name === 'NotFoundError') return openCallMedia(false);
    if (name === 'NotFoundError') throw new CallMediaError('noDevice');
    if (name === 'NotReadableError' || name === 'AbortError') throw new CallMediaError('busy');
    throw err;
  }
}
