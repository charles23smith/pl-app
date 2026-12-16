// Business rule: which day of the program is "today"? Pure function, no database, easy to test.
//
// For a block without a start date (#72 picks by date otherwise, see calendarToday), and as the fallback
// for days that can't be dated.
// ASSUMPTION (documented in SPEC.md §3.1 / issue #9): "today" is based on progress, not the calendar.
//   1. A day is unfinished if it has at least one set that isn't completed.
//   2. Days with no sets at all are ignored, and so are rest days (#65): there's nothing to log on them.
//   3. Today = the unfinished day with the lowest week, then the earliest in the week.
//      (Equivalent to: the earliest unfinished week, then the first unfinished day in it.)
// So a missed session is never skipped: the app waits on it until it's logged.

export type DaySummary = {
  id: number;
  week: number;
  position: number; // place in the week as the sheet lays it out, rest days included
  rest: boolean;
  totalSets: number;
  incompleteSets: number;
};

const inProgramOrder = (a: DaySummary, b: DaySummary) => a.week - b.week || a.position - b.position;

// Every day you can step through, in program order: training days with sets, and rest days (#65).
export function programDays(days: DaySummary[]): DaySummary[] {
  return days.filter((d) => d.rest || d.totalSets > 0).sort(inProgramOrder);
}

// The days you can train, in program order. Rest days and days with no sets are left out.
export function trainingDays(days: DaySummary[]): DaySummary[] {
  return days.filter((d) => !d.rest && d.totalSets > 0).sort(inProgramOrder);
}

// Returns the id of today's day, or null if every day is finished.
export function pickToday(days: DaySummary[]): number | null {
  return trainingDays(days).find((d) => d.incompleteSets > 0)?.id ?? null;
}

// The days either side of `dayId`, rest days included, whether or not anything is logged; null at either
// end of the program. Returns null if `dayId` isn't a day of this program you can step to.
export function dayNeighbours(
  days: DaySummary[],
  dayId: number,
): { previousDayId: number | null; nextDayId: number | null } | null {
  const ordered = programDays(days);
  const i = ordered.findIndex((d) => d.id === dayId);
  if (i === -1) return null;
  return { previousDayId: ordered[i - 1]?.id ?? null, nextDayId: ordered[i + 1]?.id ?? null };
}

// The program's last training day, for looking back once every set is done.
export function lastDay(days: DaySummary[]): number | null {
  return trainingDays(days).at(-1)?.id ?? null;
}
