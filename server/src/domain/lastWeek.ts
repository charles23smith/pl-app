// What was logged on the same row last week (#109), shown in the logging sheet while today's weight is chosen.
//
// "The same row last week": week N−1 of the same block, the same day number (the day is found by the caller),
// the same exercise with the same sets and reps ("1x7" ↔ "1x7"; the RPE or % after "@" may change from week
// to week), and the same place among those rows on the day. A row whose scheme changed ("1x5" last week,
// "1x7" now) has nothing to show: a weight for 5 reps says little about 7. Sets are matched by set number.

export type LoggedSet = { weight: number | null; weightText: string | null; reps: number | null; rpe: number | null; rpeMax: number | null };
// scheme: each set's target reps as prescribed, in set order ("1x7" → ["7"], "3x8-10" → ["8-10", "8-10", "8-10"])
export type RowRef = { dayExerciseId: number; exerciseId: number; position: number; scheme: string[] };
export type LastWeekRow = RowRef & { sets: (LoggedSet & { setNo: number; done: boolean })[] };

// For each of today's rows: last week's set with the same set number, as logged (null: not done, or no such
// set). A row with nothing done last week isn't in the map.
export function lastWeekSets(today: (RowRef & { setNos: number[] })[], lastWeek: LastWeekRow[]): Map<number, (LoggedSet | null)[]> {
  const result = new Map<number, (LoggedSet | null)[]>();
  for (const row of today) {
    const match = sameRow(row, today, lastWeek);
    if (!match) continue;
    const sets = row.setNos.map((setNo) => {
      const set = match.sets.find((s) => s.setNo === setNo);
      if (!set?.done) return null;
      return { weight: set.weight, weightText: set.weightText, reps: set.reps, rpe: set.rpe, rpeMax: set.rpeMax };
    });
    if (sets.some((s) => s !== null)) result.set(row.dayExerciseId, sets);
  }
  return result;
}

// The nth row of this exercise and scheme today ↔ the nth such row last week, both in sheet order.
function sameRow<T extends RowRef>(row: RowRef, today: RowRef[], lastWeek: T[]): T | undefined {
  const key = row.scheme.join(",");
  const inOrder = <R extends RowRef>(rows: R[]) =>
    rows.filter((x) => x.exerciseId === row.exerciseId && x.scheme.join(",") === key).sort((a, b) => a.position - b.position);
  return inOrder(lastWeek)[inOrder(today).indexOf(row)];
}
