import type { Locale } from '@pranora/i18n';

type Named = { nameBn?: string | null; nameEn?: string | null };
type Addressed = { addressBn?: string | null; addressEn?: string | null };

/** The name in the chosen language, or in the other one when it is missing. */
export const localName = (row: Named, locale: Locale) =>
  (locale === 'bn' ? row.nameBn || row.nameEn : row.nameEn || row.nameBn) ?? '';

export const localAddress = (row: Addressed, locale: Locale) =>
  (locale === 'bn' ? row.addressBn || row.addressEn : row.addressEn || row.addressBn) ?? '';
