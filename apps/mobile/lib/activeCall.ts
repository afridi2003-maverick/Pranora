import { NativeModules } from 'react-native';

/** False in Expo Go and in the browser, which do not contain the call library. */
export const isCallSupported = Boolean(NativeModules.WebRTCModule);

let hangUp: (() => Promise<void>) | null = null;

/** The call that is open now. Kept apart from the call library, so any screen can use it. */
export function setActiveCall(end: (() => Promise<void>) | null) {
  hangUp = end;
}

/** For signing out: the call has to be left while the session still works, but a bad connection must not keep anyone signed in. */
export async function endActiveCall(): Promise<void> {
  if (!hangUp) return;
  const limit = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await Promise.race([hangUp().catch(() => undefined), limit]);
}
