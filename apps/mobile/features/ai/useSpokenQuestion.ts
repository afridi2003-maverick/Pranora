import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system';
import { useLocale } from '@pranora/i18n';
import { useSession } from '../../hooks/useSession';
import { writeDown } from '../../lib/assistant-api';

const LIMIT_SECONDS = 30;
/** A tap by mistake, not a question. */
const SHORTEST_MS = 500;

/** One channel at a low rate is enough for speech and keeps the upload small. */
const SPEECH: Audio.RecordingOptions = {
  android: {
    extension: '.m4a',
    outputFormat: Audio.AndroidOutputFormat.MPEG_4,
    audioEncoder: Audio.AndroidAudioEncoder.AAC,
    sampleRate: 16_000,
    numberOfChannels: 1,
    bitRate: 32_000,
  },
  ios: {
    extension: '.m4a',
    outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
    audioQuality: Audio.IOSAudioQuality.MEDIUM,
    sampleRate: 16_000,
    numberOfChannels: 1,
    bitRate: 32_000,
  },
  web: {},
};

export type MicProblem = 'denied' | 'limit' | 'failed';

/** Records a question and gives it back as text, so that the person can read it before sending. */
export function useSpokenQuestion(
  onText: (text: string) => void,
  onProblem: (problem: MicProblem) => void
) {
  const { supabase } = useSession();
  const { locale } = useLocale();
  const [status, setStatus] = useState<'idle' | 'recording' | 'writing'>('idle');
  const [seconds, setSeconds] = useState(0);
  const recordingRef = useRef<Audio.Recording | null>(null);
  /** Goes up with every recording and when one is given up, so that a late step does nothing. */
  const turnRef = useRef(0);

  /** Turns the microphone off and returns the sound, which then no longer exists on the phone. */
  const finish = async (): Promise<string | null> => {
    const recording = recordingRef.current;
    recordingRef.current = null;
    if (!recording) return null;
    const { durationMillis } = await recording.stopAndUnloadAsync();
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    const uri = recording.getURI();
    if (!uri) return null;
    try {
      if (durationMillis < SHORTEST_MS) return null;
      return await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
    } finally {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  };

  const cancel = useCallback(() => {
    turnRef.current += 1;
    setStatus('idle');
    void finish().catch(() => undefined);
  }, []);

  const start = async () => {
    if (status !== 'idle') return;
    const turn = ++turnRef.current;
    try {
      if (!(await Audio.requestPermissionsAsync()).granted) return onProblem('denied');
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(SPEECH);
      recordingRef.current = recording;
      // Left while the microphone was being opened
      if (turnRef.current !== turn) return void finish().catch(() => undefined);
      setSeconds(0);
      setStatus('recording');
    } catch {
      if (turnRef.current === turn) onProblem('failed');
    }
  };

  const stop = async () => {
    if (!recordingRef.current) return;
    const turn = turnRef.current;
    setStatus('writing');
    try {
      const sound = await finish();
      if (turnRef.current !== turn) return;
      const answer =
        sound && supabase
          ? await writeDown(supabase, sound, locale === 'en' ? 'en' : 'bn')
          : { problem: 'failed' as const };
      if (turnRef.current !== turn) return;
      if ('text' in answer) onText(answer.text);
      else onProblem(answer.problem);
    } catch {
      if (turnRef.current === turn) onProblem('failed');
    } finally {
      if (turnRef.current === turn) setStatus('idle');
    }
  };
  const stopRef = useRef(stop);
  useEffect(() => {
    stopRef.current = stop;
  });

  useEffect(() => {
    if (status !== 'recording') return undefined;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(passed);
      if (passed >= LIMIT_SECONDS) void stopRef.current();
    }, 500);
    // The microphone must not stay on when the person leaves the app
    const listener = AppState.addEventListener(
      'change',
      (state) => state === 'background' && cancel()
    );
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, [status, cancel]);

  useFocusEffect(useCallback(() => cancel, [cancel]));

  return { status, seconds, start, stop, cancel };
}
