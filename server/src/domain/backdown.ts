// Backdown rows (#66): a row prescribed as a % off the top set ("2x4@-14%") needs to know which earlier row
// of the day that top set is. Pure functions, no database. The weights themselves are worked out on the
// client, from the top set's saved weight (client/src/today/backdown.ts).

import { backdownPct, parsePrescription, withoutBrackets } from "./prescription.js";

// A row of the day: one line of the coach's sheet (#55). `prescription` is its sets' ("2x4@-14%").
export type DayRow = { id: number; position: number; name: string; category: string; prescription: string | null };

export type Backdown = {
  pctLow: number; // "-12-14%" → 12 and 14; "-12%" → 12 and 12
  pctHigh: number;
  topRowId: number | null; // null: no top set chosen, and none could be guessed
  topSetNo: number | null; // null: the top row's heaviest set
  guessed: boolean; // true until the athlete picks one
};

const MAIN_LIFTS = new Set(["squat", "bench", "deadlift"]);
const sameName = (a: string, b: string) => withoutBrackets(a).toLowerCase() === withoutBrackets(b).toLowerCase();

// A row set off another set can't be the top set: a % backdown ("-14%", "12% less") or anything after @ that
// starts with + or - ("+10-15kg of top") or says what it's "of" ("95% of rep set").
const RELATIVE = /^[+\-−–]|\bof (the )?(top|rep|single|first)\b/i;
export function isRelative(prescription: string | null): boolean {
  if (backdownPct(prescription) !== null) return true;
  const intensity = prescription === null ? null : parsePrescription(prescription)?.intensity;
  return !!intensity && RELATIVE.test(intensity);
}

// The top set to assume for `row` until one is chosen: the nearest row above it with the same exercise
// (brackets ignored) that isn't itself relative to another set; otherwise the nearest such row of the same
// main lift (squat, bench or deadlift); otherwise none.
export function guessTopRow(rows: DayRow[], row: DayRow): number | null {
  const above = rows
    .filter((r) => r.position < row.position && !isRelative(r.prescription))
    .sort((a, b) => b.position - a.position);
  const byName = above.find((r) => sameName(r.name, row.name));
  const byLift = MAIN_LIFTS.has(row.category) ? above.find((r) => r.category === row.category) : undefined;
  return (byName ?? byLift)?.id ?? null;
}

// What the day response says about a row's backdown: null for a row that isn't a % backdown. A saved choice
// wins while its row is still on the day; otherwise the guess.
export function backdownOf(rows: DayRow[], row: DayRow & { topRowId: number | null; topSetNo: number | null }): Backdown | null {
  const pct = backdownPct(row.prescription);
  if (pct === null) return null;
  const [pctLow, pctHigh] = pct;
  if (row.topRowId !== null && rows.some((r) => r.id === row.topRowId && r.position < row.position)) {
    return { pctLow, pctHigh, topRowId: row.topRowId, topSetNo: row.topSetNo, guessed: false };
  }
  return { pctLow, pctHigh, topRowId: guessTopRow(rows, row), topSetNo: null, guessed: true };
}
