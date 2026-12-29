/** The page a push opens, without the language. Anything else opens the inbox. */
const PAGES: Record<string, string> = {
  booking: '/bookings',
  reminder: '/reminders',
  call_waiting: '/bookings',
  consult_accepted: '/online-consult',
  consult_requested: '/dashboard/doctor/online',
  role_reviewed: '/dashboard',
  provider_reviewed: '/dashboard',
  provider_submitted: '/admin/verifications?tab=businesses',
  nearby_lost_found_alert: '/rescue/lost-found',
};

/** Where the app has the page at another address than the website. */
const PHONE_PAGES: Record<string, string> = {
  consult_requested: '/provider/online',
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export interface PushText {
  notification_id: string;
  locale: string;
  title: string | null;
  topic: string | null;
  /** Only for a waiting call: which one it is. Missing while the database is a version behind. */
  consultation_id?: string | null;
  booking_id?: string | null;
}

const localeOf = (job: PushText) => (job.locale === 'en' ? 'en' : 'bn');

function callRoomOf(job: PushText): string | null {
  if (job.topic !== 'call_waiting') return null;
  if (UUID.test(job.consultation_id ?? '')) return `/calls/room?consult=${job.consultation_id}`;
  if (UUID.test(job.booking_id ?? '')) return `/calls/room?booking=${job.booking_id}`;
  return null;
}
const pageOf = (job: PushText) =>
  callRoomOf(job) ?? ((job.topic && PAGES[job.topic]) || '/notifications');
const phonePageOf = (job: PushText) => (job.topic && PHONE_PAGES[job.topic]) || pageOf(job);
const titleOf = (job: PushText) =>
  job.title || (localeOf(job) === 'en' ? 'New notification' : 'নতুন বিজ্ঞপ্তি');

/** What the browser receives. Only the title: it can be read on a locked screen. */
export function buildPushMessage(job: PushText): string {
  const locale = localeOf(job);
  return JSON.stringify({
    title: titleOf(job),
    lang: locale,
    tag: job.notification_id,
    url: `/${locale}${pageOf(job)}`,
  });
}

export interface PhoneMessage {
  to: string;
  title: string;
  data: { url: string };
  ttl: number;
  priority: 'default' | 'high';
  sound: 'default';
  channelId: 'default';
}

/** What Expo passes on to a phone. Only the title here too; the app checks the page before it opens it. */
export function buildPhoneMessage(job: PushText & { endpoint: string; ttl: number }): PhoneMessage {
  return {
    to: job.endpoint,
    title: titleOf(job),
    data: { url: phonePageOf(job) },
    ttl: job.ttl,
    priority: job.topic === 'call_waiting' ? 'high' : 'default',
    sound: 'default',
    channelId: 'default',
  };
}
