const HOUR = 3_600_000;

/** A reminder later than this is not sent: after a long stop, old ones would all arrive at once. */
export const TOO_LATE_HOURS = 24;

export function tooLateSince(now: Date): Date {
  return new Date(now.getTime() - TOO_LATE_HOURS * HOUR);
}

/** The first time after now that keeps the rhythm of a repeating reminder. */
export function nextRemindAt(remindAt: string, repeatDays: number, now: Date): Date {
  const first = new Date(remindAt).getTime();
  const step = repeatDays * 24 * HOUR;
  const steps = Math.max(1, Math.floor((now.getTime() - first) / step) + 1);
  return new Date(first + steps * step);
}
