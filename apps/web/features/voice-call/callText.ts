import { removeUnsafeAdvice } from '@pranora/api';
import { formatNumber, type Locale } from '@pranora/i18n';
import type { CallLine } from './useVoiceCall';

const squeeze = (text: string) => text.replace(/\s+/g, '');

/** True when the written chat would have cut something out. Spoken words cannot be taken back. */
export const isUnsafe = ({ who, text }: CallLine) =>
  who === 'model' && squeeze(removeUnsafeAdvice(text)) !== squeeze(text);

/** Minutes and seconds, such as 04:07. */
export function callClock(seconds: number, locale: Locale): string {
  const two = (n: number) => formatNumber(n, locale, { minimumIntegerDigits: 2 });
  return `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
}
