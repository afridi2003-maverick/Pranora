/** Full months since a birth date (YYYY-MM-DD), by the calendar in Dhaka. */
export function ageInMonths(birthDate: string, now: Date = new Date()): number {
  // Dhaka is always 6 hours ahead of UTC
  const today = new Date(now.getTime() + 6 * 3_600_000);
  const [year = 0, month = 0, day = 0] = birthDate.slice(0, 10).split('-').map(Number);
  const months = (today.getUTCFullYear() - year) * 12 + (today.getUTCMonth() + 1 - month);
  // A month counts once its day has come
  return Math.max(0, months - (today.getUTCDate() < day ? 1 : 0));
}
