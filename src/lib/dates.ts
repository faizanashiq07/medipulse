const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Returns the local calendar-day boundary for date-only operational calculations. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Returns signed whole calendar days from `from` to `to`, including across DST changes. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round(
    (startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_IN_MS,
  );
}

/** Adds whole local calendar days without carrying a time-of-day offset. */
export function addCalendarDays(date: Date, days: number): Date {
  const result = startOfDay(date);
  result.setDate(result.getDate() + Math.ceil(days));
  return result;
}

/** Formats a local calendar date without converting it through UTC. */
export function toDateOnly(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
