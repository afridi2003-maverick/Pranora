/** The page a push opens, without the language. Anything else opens the inbox. */
const PAGES: Record<string, string> = {
  booking: '/bookings',
  reminder: '/reminders',
  call_waiting: '/bookings',
  role_reviewed: '/dashboard',
  provider_reviewed: '/dashboard',
  provider_submitted: '/admin/verifications?tab=businesses',
  nearby_lost_found_alert: '/rescue/lost-found',
};

export interface PushText {
  notification_id: string;
  locale: string;
  title: string | null;
  topic: string | null;
}

const localeOf = (job: PushText) => (job.locale === 'en' ? 'en' : 'bn');
const pageOf = (job: PushText) => (job.topic && PAGES[job.topic]) || '/notifications';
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
    data: { url: pageOf(job) },
    ttl: job.ttl,
    priority: job.topic === 'call_waiting' ? 'high' : 'default',
    sound: 'default',
    channelId: 'default',
  };
}
