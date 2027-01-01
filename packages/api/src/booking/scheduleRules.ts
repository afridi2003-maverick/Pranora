interface DayRule {
  weekday: number;
  startTime: string;
  endTime: string;
  mode: 'slot' | 'serial';
  slotMinutes: number;
  capacity: number;
  maxSerials?: number | null;
}

export type ScheduleProblem = 'noTimes' | 'badTimes' | 'tooShort' | 'badCapacity' | 'badSerials';

const minutes = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour! * 60 + minute!;
};

const wholeBetween = (value: number | null | undefined, low: number, high: number) =>
  Number.isInteger(value) && value! >= low && value! <= high;

/** What is wrong with one open day, or null when it can be saved. */
export function dayProblem(rule: DayRule): ScheduleProblem | null {
  if (!rule.startTime || !rule.endTime) return 'noTimes';
  const length = minutes(rule.endTime) - minutes(rule.startTime);
  if (length <= 0) return 'badTimes';
  if (rule.mode === 'serial') return wholeBetween(rule.maxSerials, 1, 200) ? null : 'badSerials';
  if (length < rule.slotMinutes) return 'tooShort';
  return wholeBetween(rule.capacity, 1, 10) ? null : 'badCapacity';
}

/** The start of every visit that fits in one open day, as ISO times. `date` is a day in Dhaka. */
export function visitTimes(
  rule: Pick<DayRule, 'startTime' | 'endTime' | 'slotMinutes'>,
  date: string
): string[] {
  const start = minutes(rule.startTime);
  const count = Math.floor((minutes(rule.endTime) - start) / rule.slotMinutes);
  const midnight = Date.parse(`${date}T00:00:00+06:00`);
  return Array.from({ length: Math.max(0, count) }, (_, i) =>
    new Date(midnight + (start + i * rule.slotMinutes) * 60_000).toISOString()
  );
}

/** Whether two sets of hours on the same weekday run into each other. */
export function hoursOverlap(
  a: Pick<DayRule, 'startTime' | 'endTime'>,
  b: Pick<DayRule, 'startTime' | 'endTime'>
): boolean {
  if (!a.startTime || !a.endTime || !b.startTime || !b.endTime) return false;
  return minutes(a.startTime) < minutes(b.endTime) && minutes(b.startTime) < minutes(a.endTime);
}
