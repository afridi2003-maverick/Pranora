import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';

/** The only screens a push may open. Anything else opens the inbox. */
const SCREENS = ['/bookings', '/reminders', '/rescue/lost-found'];

/** Opens the right screen when a push is tapped, also when the tap started the app. */
export function PushTaps() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const request = response?.notification.request;
    if (!request || handled.current === request.identifier) return;
    handled.current = request.identifier;
    const url = request.content.data?.url;
    router.push((SCREENS.includes(url) ? url : '/notifications') as never);
  }, [response, router]);

  return null;
}
