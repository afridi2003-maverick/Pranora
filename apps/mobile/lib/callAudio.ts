import { DeviceEventEmitter, Platform } from 'react-native';
import InCallManager from 'react-native-incall-manager';

type Route = 'SPEAKER_PHONE' | 'EARPIECE' | 'WIRED_HEADSET' | 'BLUETOOTH';

/** Where the sound goes when the speaker is off: a headset first, then the phone at the ear. */
const QUIET: Route[] = ['BLUETOOTH', 'WIRED_HEADSET', 'EARPIECE'];

let available: Route[] = [];

/**
 * Puts the phone in call mode: sound through the speaker for video and at the ear for audio,
 * or through a headset when there is one. Returns what ends it.
 */
export function startCallAudio(isVideo: boolean, onSpeaker: (on: boolean) => void): () => void {
  available = [];
  onSpeaker(isVideo);
  // Android only: a headset that is connected during the call takes over
  const listener = DeviceEventEmitter.addListener(
    'onAudioDeviceChanged',
    (event: { availableAudioDeviceList?: string; selectedAudioDevice?: string }) => {
      try {
        available = JSON.parse(event.availableAudioDeviceList ?? '[]') as Route[];
      } catch {
        available = [];
      }
      onSpeaker(event.selectedAudioDevice === 'SPEAKER_PHONE');
    }
  );
  InCallManager.start({ media: isVideo ? 'video' : 'audio' });
  return () => {
    listener.remove();
    InCallManager.stop();
  };
}

export async function setSpeaker(on: boolean): Promise<void> {
  if (Platform.OS !== 'android') {
    InCallManager.setForceSpeakerphoneOn(on);
    return;
  }
  const quiet = QUIET.find((route) => available.includes(route)) ?? 'EARPIECE';
  await InCallManager.chooseAudioRoute(on ? 'SPEAKER_PHONE' : quiet);
}
