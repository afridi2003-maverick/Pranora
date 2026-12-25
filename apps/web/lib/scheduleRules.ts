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
