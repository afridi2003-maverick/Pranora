/** The only screens a push may open. Anything else opens the inbox. */
const SCREENS = ['/bookings', '/reminders', '/rescue/lost-found', '/online-consult', '/provider/online'];

/** The room of one call, with a real id and nothing after it. The database still decides who gets in. */
const CALL_ROOM = /^\/calls\/room\?(consult|booking)=[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** What a push names is never trusted: it can only pick one of the app's own screens. */
export function pushRoute(url: unknown): string {
  if (typeof url !== 'string') return '/notifications';
  return SCREENS.includes(url) || CALL_ROOM.test(url) ? url : '/notifications';
}
