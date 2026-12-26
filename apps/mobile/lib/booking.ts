import type { Locale } from '@pranora/i18n';

/** Clinics work in Dhaka time, whatever the phone is set to. */
const DHAKA = 'Asia/Dhaka';

/** The date in Dhaka as YYYY-MM-DD. Dhaka is always six hours ahead of UTC. */
export const toDhakaDate = (time: number) => new Date(time + 6 * 3_600_000).toISOString().slice(0, 10);

const format = (iso: string, locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', { ...options, timeZone: DHAKA }).format(new Date(iso));

export const formatVisitDay = (iso: string, locale: Locale) =>
  format(iso, locale, { weekday: 'short', day: 'numeric', month: 'short' });

export const formatVisitHour = (iso: string, locale: Locale) =>
  format(iso, locale, { hour: 'numeric', minute: '2-digit', hour12: true });

export const formatVisitTime = (iso: string | null | undefined, locale: Locale) =>
  iso ? `${formatVisitDay(iso, locale)}, ${formatVisitHour(iso, locale)}` : '—';
