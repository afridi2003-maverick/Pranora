import {
  hasPushDevice,
  removePushDevice,
  savePushDevice,
  type TypedSupabaseClient,
} from '@pranora/api';

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? '';

/** False until the site has its push key; the setting stays hidden then. */
export const isPushConfigured = PUBLIC_KEY !== '';

export type PushState = 'unsupported' | 'blocked' | 'off' | 'on';

function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const worker = await navigator.serviceWorker.getRegistration('/');
  return (await worker?.pushManager.getSubscription()) ?? null;
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const text = atob(key.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

export async function readPushState(client: TypedSupabaseClient): Promise<PushState> {
  if (!isSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const subscription = await currentSubscription();
  if (!subscription || Notification.permission !== 'granted') return 'off';
  // On a shared computer the browser may still belong to someone else
  return (await hasPushDevice(client, subscription.endpoint)) ? 'on' : 'off';
}

/** Asks for permission, so it must be called from a tap. */
export async function turnPushOn(client: TypedSupabaseClient): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';

  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  const worker = await navigator.serviceWorker.ready;
  // One left over from another person or an older key cannot be used again
  await (await worker.pushManager.getSubscription())?.unsubscribe();
  const subscription = await worker.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(PUBLIC_KEY),
  });

  const { endpoint, keys } = subscription.toJSON();
  try {
    await savePushDevice(client, {
      endpoint: endpoint!,
      p256dh: keys!.p256dh!,
      authKey: keys!.auth!,
    });
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
  return 'on';
}

/** Stops push in this browser. Without a connection the browser still refuses new ones. */
export async function turnPushOff(client: TypedSupabaseClient): Promise<void> {
  if (!isSupported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await removePushDevice(client, subscription.endpoint);
}

/** For signing out: the next person here must not get these notifications, but a bad connection must not keep anyone signed in. */
export async function forgetPushOnSignOut(client: TypedSupabaseClient): Promise<void> {
  const limit = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await Promise.race([turnPushOff(client).catch(() => {}), limit]);
}
