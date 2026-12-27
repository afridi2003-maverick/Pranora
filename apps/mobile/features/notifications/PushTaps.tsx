import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { pushRoute } from '../../lib/pushRoute';

/** Opens the right screen when a push is tapped, also when the tap started the app. */
export function PushTaps() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const request = response?.notification.request;
    if (!request || handled.current === request.identifier) return;
    handled.current = request.identifier;
    // navigate, not push: a call room must not be open twice
    router.navigate(pushRoute(request.content.data?.url) as never);
  }, [response, router]);

  return null;
}
