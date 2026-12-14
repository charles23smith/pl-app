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

// Returns the id of today's day, or null if every day is finished.
export function pickToday(days: DaySummary[]): number | null {
  const unfinished = days
    .filter((d) => d.totalSets > 0 && d.incompleteSets > 0)
    .sort((a, b) => a.week - b.week || a.day - b.day);
  return unfinished[0]?.id ?? null;
}
