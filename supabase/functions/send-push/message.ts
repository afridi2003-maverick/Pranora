/** The page a push opens, without the language. Anything else opens the inbox. */
const PAGES: Record<string, string> = {
  booking: '/bookings',
  reminder: '/reminders',
  call_waiting: '/bookings',
  role_reviewed: '/dashboard',
  provider_reviewed: '/dashboard',
  nearby_lost_found_alert: '/rescue/lost-found',
};

export interface PushText {
  notification_id: string;
  locale: string;
  title: string | null;
  topic: string | null;
}

/** What the browser receives. Only the title: it can be read on a locked screen. */
export function buildPushMessage(job: PushText): string {
  const locale = job.locale === 'en' ? 'en' : 'bn';
  const page = (job.topic && PAGES[job.topic]) || '/notifications';
  return JSON.stringify({
    title: job.title || (locale === 'en' ? 'New notification' : 'নতুন বিজ্ঞপ্তি'),
    lang: locale,
    tag: job.notification_id,
    url: `/${locale}${page}`,
  });
}
