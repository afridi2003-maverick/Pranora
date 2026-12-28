'use client';

import { useEffect, useState } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallDevice = 'ios' | 'android' | 'computer';

// The browser sends this once, often before the part of the page that needs it is ready
let savedPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const tellListeners = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // our own button asks instead
    savedPrompt = event as InstallPromptEvent;
    tellListeners();
  });
  window.addEventListener('appinstalled', () => {
    savedPrompt = null;
    tellListeners();
  });
}

function readDevice(): InstallDevice {
  const agent = navigator.userAgent;
  // An iPad says it is a Mac, but no Mac has a touch screen
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(agent) ? 'android' : 'computer';
}

/** Puts the website on the home screen as an app. Null `device` means it is not known yet. */
export function useInstallApp() {
  const [device, setDevice] = useState<InstallDevice | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [canAsk, setCanAsk] = useState(false);

  useEffect(() => {
    const update = () => setCanAsk(savedPrompt !== null);
    const markInstalled = () => setIsInstalled(true);
    setDevice(readDevice());
    setIsInstalled(
      window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
    update();
    listeners.add(update);
    window.addEventListener('appinstalled', markInstalled);
    return () => {
      listeners.delete(update);
      window.removeEventListener('appinstalled', markInstalled);
    };
  }, []);

  /** Opens the browser's own install question. It can be used only once. */
  const install = async () => {
    const prompt = savedPrompt;
    if (!prompt) return;
    savedPrompt = null;
    tellListeners();
    await prompt.prompt();
  };

  return { device, isInstalled, canAsk, install };
}
