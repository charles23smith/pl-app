// Business rule: which day of the program is "today"? Pure function, no database, easy to test.
//
// ASSUMPTION (documented in SPEC.md §3.1 / issue #9): "today" is based on progress, not the calendar.
//   1. A day is unfinished if it has at least one set that isn't completed.
//   2. Days with no sets at all are ignored.
//   3. Today = the unfinished day with the lowest week, then the lowest day number.
//      (Equivalent to: the earliest unfinished week, then the first unfinished day in it.)
// So a missed session is never skipped: the app waits on it until it's logged.

export type DaySummary = {
  id: number;
  week: number;
  day: number;
  totalSets: number;
  incompleteSets: number;
};

// The days you can train or step through, in program order: week, then day. Days with no sets are left out.
export function trainingDays(days: DaySummary[]): DaySummary[] {
  return days.filter((d) => d.totalSets > 0).sort((a, b) => a.week - b.week || a.day - b.day);
}

// Returns the id of today's day, or null if every day is finished.
export function pickToday(days: DaySummary[]): number | null {
  return trainingDays(days).find((d) => d.incompleteSets > 0)?.id ?? null;
}

// The days either side of `dayId`, whether or not anything is logged; null at either end of the program.
// Returns null if `dayId` isn't a training day of this program.
export function dayNeighbours(
  days: DaySummary[],
  dayId: number,
): { previousDayId: number | null; nextDayId: number | null } | null {
  const ordered = trainingDays(days);
  const i = ordered.findIndex((d) => d.id === dayId);
  if (i === -1) return null;
  return { previousDayId: ordered[i - 1]?.id ?? null, nextDayId: ordered[i + 1]?.id ?? null };
}

// The program's last training day, for looking back once every set is done.
export function lastDay(days: DaySummary[]): number | null {
  return trainingDays(days).at(-1)?.id ?? null;
}
