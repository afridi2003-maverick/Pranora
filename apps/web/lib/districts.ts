import { DISTRICTS } from '@pranora/api';

/** The 64 districts, by the ids the database uses. Never type these ids by hand. */
export const DISTRICT_MAP: Record<number, { bn: string; en: string }> = Object.fromEntries(
  DISTRICTS.map((d) => [d.id, { bn: d.nameBn, en: d.nameEn }])
);

export const DHAKA_DISTRICT_ID = DISTRICTS.find((d) => d.nameEn === 'Dhaka')!.id;

/** Districts in alphabetical order for a select box. */
export function districtOptions(isBangla: boolean): { id: number; name: string }[] {
  return DISTRICTS.map((d) => ({ id: d.id, name: isBangla ? d.nameBn : d.nameEn })).sort((a, b) =>
    a.name.localeCompare(b.name, isBangla ? 'bn' : 'en')
  );
}

export const divisionOfDistrict = (districtId: number) =>
  DISTRICTS.find((d) => d.id === districtId)?.divisionId;
