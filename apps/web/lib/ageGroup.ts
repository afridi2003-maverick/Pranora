export type AgeGroup = 'all' | 'baby' | 'young' | 'adult';

/** Whether an animal belongs in an age group. One whose age is not known is only in 'all'. */
export function isInAgeGroup(months: number | null | undefined, group: AgeGroup): boolean {
  if (group === 'all') return true;
  if (months === null || months === undefined) return false;
  if (group === 'baby') return months < 6;
  if (group === 'young') return months >= 6 && months < 24;
  return months >= 24;
}
