'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { splitForSpeech } from '@pranora/api';

/** The voice list can be empty at first, because the browser loads it in the background. */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const ready = synth.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener?.('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(finish, 1500);
    synth.addEventListener?.('voiceschanged', finish);
  });
}

/**
 * Reads messages aloud. `onUnavailable` runs when the browser has no voice for the language:
 * without one, some browsers stay silent and still report that they finished.
 */
export function useSpeaker(onUnavailable: (lang: 'bn' | 'en') => void) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  // Each start or stop gets a new number, so a late event from an older one is ignored
  const runRef = useRef(0);

  const stop = useCallback(() => {
    runRef.current += 1;
    window.speechSynthesis?.cancel();
    setPlayingId(null);
  }, []);

  useEffect(
    () => () => {
      runRef.current += 1;
      window.speechSynthesis?.cancel();
    },
    []
  );

  const speak = async (text: string, id: string) => {
    const lang = /[\u0980-\u09FF]/.test(text) ? 'bn' : 'en';
    stop();
    if (!window.speechSynthesis) {
      onUnavailable(lang);
      return;
    }
    const run = runRef.current;
    setPlayingId(id);

    const voices = await loadVoices();
    if (run !== runRef.current) return;

    const tags = lang === 'bn' ? ['bn-bd', 'bn'] : ['en-us', 'en'];
    const voice = tags
      .map((tag) => voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(tag)))
      .find(Boolean);
    // An empty list can mean the phone picks the voice itself, so only a list without one is a no
    if (!voice && voices.length > 0) {
      setPlayingId(null);
      onUnavailable(lang);
      return;
    }

    // Read in short parts: some browsers cut off a long text
    const parts = splitForSpeech(text);
    const next = (index: number) => {
      if (run !== runRef.current) return;
      const part = parts[index];
      if (!part) {
        setPlayingId(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.lang = voice?.lang ?? (lang === 'bn' ? 'bn-BD' : 'en-US');
      utterance.rate = 0.95;
      if (voice) utterance.voice = voice;
      utterance.onend = () => next(index + 1);
      utterance.onerror = () => {
        if (run !== runRef.current) return;
        setPlayingId(null);
        onUnavailable(lang);
      };
      window.speechSynthesis.speak(utterance);
    };
    next(0);
  };

  return { playingId, speak, stop };
}
