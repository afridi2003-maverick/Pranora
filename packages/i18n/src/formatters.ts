import type { Locale } from '@pranora/types';

// ─── Bengali digit conversion ────────────────────────────────────────────────

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

/** Convert ASCII digits in a string to Bengali script numerals. */
export function toBanglaDigits(numStr: string): string {
  return numStr.replace(/\d/g, (d) => BN_DIGITS[parseInt(d, 10)] ?? d);
}

/** Convert Bengali script numerals back to ASCII digits. */
export function toAsciiDigits(str: string): string {
  return str.replace(/[০-৯]/g, (d) => {
    const idx = BN_DIGITS.indexOf(d as (typeof BN_DIGITS)[number]);
    return idx === -1 ? d : String(idx);
  });
}

// ─── Currency ────────────────────────────────────────────────────────────────

/**
 * Format an amount in BDT (Bangladeshi Taka).
 *
 * Rules (docs/rules.md §4):
 * - bn: Bengali numerals + ৳ prefix, thousands-grouped via Intl
 * - en: Western numerals + ৳ prefix
 * - Input must be in BDT; never floats for totals — use integer poisha ÷ 100
 *   before calling this.
 */
export function formatCurrency(
  amount: number,
  locale: Locale = 'bn',
  options: { showSymbol?: boolean } = {}
): string {
  const { showSymbol = true } = options;
  const symbol = showSymbol ? '৳' : '';

  if (locale === 'bn') {
    // Intl formats in Bengali numerals automatically for 'bn-BD'
    const formatted = new Intl.NumberFormat('bn-BD', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(amount);
    return `${symbol} ${formatted}`.trimStart();
  }

  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(amount);
  return `${symbol}${formatted}`;
}

// ─── Distance ────────────────────────────────────────────────────────────────

/**
 * Format a distance.
 * - < 1000 m  → "৫০০ মি." / "500 m"
 * - ≥ 1000 m  → "১.৫ কি.মি." / "1.5 km"
 */
export function formatDistance(meters: number, locale: Locale = 'bn'): string {
  if (meters < 1000) {
    const m = Math.round(meters).toString();
    return locale === 'bn' ? `${toBanglaDigits(m)} মি.` : `${m} m`;
  }
  const km = (meters / 1000).toFixed(1);
  return locale === 'bn' ? `${toBanglaDigits(km)} কি.মি.` : `${km} km`;
}

// ─── Numbers ─────────────────────────────────────────────────────────────────

/**
 * Format a plain number.
 * Bengali locale → Bengali script numerals with thousands grouping.
 * English locale → standard Western numerals.
 */
export function formatNumber(
  num: number,
  locale: Locale = 'bn',
  options?: Intl.NumberFormatOptions
): string {
  if (locale === 'bn') {
    return new Intl.NumberFormat('bn-BD', options).format(num);
  }
  return new Intl.NumberFormat('en-US', options).format(num);
}

// ─── Dates ───────────────────────────────────────────────────────────────────

/**
 * Today in Dhaka as YYYY-MM-DD, or a day after it. The device clock and UTC can both be on another
 * day. Dhaka is always 6 hours ahead of UTC.
 */
export function dhakaDay(daysAhead = 0, now: Date = new Date()): string {
  return new Date(now.getTime() + 6 * 3_600_000 + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

/** Days on the calendar in Dhaka until a moment: 0 is today, 1 is tomorrow, below 0 is past. */
export function dhakaDaysUntil(moment: Date | string, now: Date = new Date()): number {
  const day = (date: Date) => Date.parse(dhakaDay(0, date));
  return (day(new Date(moment)) - day(now)) / 86_400_000;
}

/** Reads a typed "2026-12-25T18:30" as Dhaka time, also in Bangla digits. Null when there is no such moment. */
export function readDhakaTime(text: string): Date | null {
  const [, day, hour = '', minute] = /^(\d{4}-\d{2}-\d{2})T(\d{1,2}):(\d{2})$/.exec(toAsciiDigits(text)) ?? [];
  if (!day || Number(hour) > 23) return null;
  const moment = new Date(`${day}T${hour.padStart(2, '0')}:${minute}:00+06:00`);
  // Some engines move 31 February to March instead of refusing it
  return !Number.isNaN(moment.getTime()) && dhakaDay(0, moment) === day ? moment : null;
}

/** The server runs in UTC and visitors can be abroad, but every visit happens in Bangladesh. */
const DHAKA = 'Asia/Dhaka';

/**
 * Format a date in medium style: "১৬ নভেম্বর ২০২৬" / "Nov 16, 2026".
 */
export function formatDate(date: Date | string, locale: Locale = 'bn'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-US', {
    dateStyle: 'medium',
    timeZone: DHAKA,
  }).format(d);
}

/**
 * Format a date in short style: "১৬/১১/২৬" / "11/16/26".
 */
export function formatShortDate(date: Date | string, locale: Locale = 'bn'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-US', {
    dateStyle: 'short',
    timeZone: DHAKA,
  }).format(d);
}

/**
 * Format a time: "বিকাল ৩:৩০" / "3:30 PM".
 */
export function formatTime(date: Date | string, locale: Locale = 'bn'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-US', {
    timeStyle: 'short',
    timeZone: DHAKA,
  }).format(d);
}

/**
 * Format a date + time together.
 */
export function formatDateTime(date: Date | string, locale: Locale = 'bn'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: DHAKA,
  }).format(d);
}

const RELATIVE_UNITS_BN = {
  minute: 'মিনিট',
  hour: 'ঘণ্টা',
  day: 'দিন',
  month: 'মাস',
  year: 'বছর',
} as const;

/** For Hermes, the engine of the Android app, which has no Intl.RelativeTimeFormat. */
function plainRelative(
  count: number,
  unit: 'second' | keyof typeof RELATIVE_UNITS_BN,
  locale: Locale
): string {
  if (unit === 'second') return locale === 'bn' ? 'এইমাত্র' : 'just now';
  if (locale === 'bn') return `${toBanglaDigits(String(count))} ${RELATIVE_UNITS_BN[unit]} আগে`;
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`;
}

/**
 * Relative time: "২ মিনিট আগে" / "2 minutes ago".
 * Falls back gracefully when RelativeTimeFormat is unavailable.
 */
export function formatRelativeDate(date: Date | string, locale: Locale = 'bn'): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diffMs = Date.now() - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  const intlLocale = locale === 'bn' ? 'bn-BD' : 'en-US';
  const rtf =
    typeof Intl.RelativeTimeFormat === 'function'
      ? new Intl.RelativeTimeFormat(intlLocale, { numeric: 'auto' })
      : null;
  const ago = (count: number, unit: 'second' | keyof typeof RELATIVE_UNITS_BN) =>
    rtf ? rtf.format(-count, unit) : plainRelative(count, unit, locale);

  if (diffSec < 60) return ago(diffSec, 'second');
  if (diffSec < 3600) return ago(Math.floor(diffSec / 60), 'minute');
  if (diffSec < 86400) return ago(Math.floor(diffSec / 3600), 'hour');
  if (diffSec < 2592000) return ago(Math.floor(diffSec / 86400), 'day');
  if (diffSec < 31536000) return ago(Math.floor(diffSec / 2592000), 'month');
  return ago(Math.floor(diffSec / 31536000), 'year');
}

// ─── Duration ────────────────────────────────────────────────────────────────

/**
 * Format a duration in minutes.
 * "৩০ মিনিট", "১ ঘণ্টা ৩০ মিনিট" / "30 min", "1 h 30 min"
 */
export function formatDuration(minutes: number, locale: Locale = 'bn'): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;

  if (locale === 'bn') {
    if (h === 0) return `${toBanglaDigits(String(m))} মিনিট`;
    if (m === 0) return `${toBanglaDigits(String(h))} ঘণ্টা`;
    return `${toBanglaDigits(String(h))} ঘণ্টা ${toBanglaDigits(String(m))} মিনিট`;
  }

  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

// ─── Age ─────────────────────────────────────────────────────────────────────

/**
 * Format an animal's age from its birth date.
 * "৬ মাস", "২ বছর ৩ মাস" / "6 months", "2 years 3 months"
 */
export function formatPetAge(birthDate: Date | string, locale: Locale = 'bn'): string {
  const born = typeof birthDate === 'string' ? birthDate.slice(0, 10) : dhakaDay(0, birthDate);
  const [bornYear = 0, bornMonth = 0, bornDay = 0] = born.split('-').map(Number);
  const [year = 0, month = 0, day = 0] = dhakaDay().split('-').map(Number);
  // A month counts once its day has come
  const totalMonths = (year - bornYear) * 12 + (month - bornMonth) - (day < bornDay ? 1 : 0);

  if (totalMonths < 1) {
    return locale === 'bn' ? '১ মাসের কম' : 'Less than 1 month';
  }

  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;

  if (locale === 'bn') {
    if (years === 0) return `${toBanglaDigits(String(months))} মাস`;
    if (months === 0) return `${toBanglaDigits(String(years))} বছর`;
    return `${toBanglaDigits(String(years))} বছর ${toBanglaDigits(String(months))} মাস`;
  }

  if (years === 0) return `${months} month${months !== 1 ? 's' : ''}`;
  if (months === 0) return `${years} year${years !== 1 ? 's' : ''}`;
  return `${years} year${years !== 1 ? 's' : ''} ${months} month${months !== 1 ? 's' : ''}`;
}
