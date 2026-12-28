import { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { isPublicPath } from '@pranora/api';
import { useSession } from './useSession';

/** Opens a screen. Visitors go to login first and return to that screen once signed in. */
export function useOpenRoute() {
  const router = useRouter();
  const { isAuthenticated } = useSession();

  return useCallback(
    (route: string) => {
      if (isAuthenticated || isPublicPath(route)) router.navigate(route as never);
      else router.navigate({ pathname: '/login', params: { next: route } } as never);
    },
    [router, isAuthenticated]
  );
}

/** Only screens of this app are allowed as a return address. Without one, sign-in opens the person's dashboard. */
export function safeNext(next: string | string[] | undefined): string {
  return typeof next === 'string' && /^\/(?![/\\])/.test(next) ? next : '/';
}

/** The emergency screen needs an account; visitors get the first aid steps on the welcome screen. */
export function useOpenEmergency() {
  const router = useRouter();
  const { isAuthenticated } = useSession();
  return useCallback(
    () => router.navigate((isAuthenticated ? '/emergency' : { pathname: '/', params: { help: '1' } }) as never),
    [router, isAuthenticated]
  );
}
