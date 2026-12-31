import type { ImportedWeek, ParsedProgram, SheetProblem } from "./parseProgram.js";

// The coach's new weeks in the block's tab (#108): weeks added to the sheet after the block was imported,
// to add to the same block without importing it again.
//
// The block has N weeks; the tab now has more. Before anything is added, the N weeks already in the app must
// still be where they were in the sheet: each week's heading the same text in the same cell ("Week 4" in M1),
// and every row the app has with its exercise in the same cell ("M14"). A week removed, moved, or with rows
// inserted above shifts them, and then the sheet has changed in a way the app can't follow: nothing is added.
// The headings matter because weeks are often copies of each other: a week put in front leaves the rows'
// cells looking the same, but not the headings. Blocks imported before #108 have no headings stored; for
// them only the rows are compared. Text isn't
// compared, so an edit inside a week already in the app (a prescription changed) doesn't get in the way;
// such edits aren't brought in either.

// What the app has of each week: its heading (null: imported before #108), and the cells of its rows'
// exercise names. Week 1 first.
export type StoredWeek = { week: number; heading: { label: string; cell: string } | null; nameCells: string[] };

export type NewWeeks =
  | { status: "none" } // the sheet has no weeks the block doesn't
  | { status: "changed" } // the weeks already in the app don't line up with the sheet any more
  | { status: "new"; weeks: ImportedWeek[]; problems: SheetProblem[] }; // problems: the new weeks' rows that can't be read

export function findNewWeeks(stored: StoredWeek[], sheet: ParsedProgram): NewWeeks {
  if (stored.length === 0 || sheet.weeks.length < stored.length) return { status: "changed" };
  for (const [i, week] of stored.entries()) {
    const now = sheet.weeks[i];
    const inSheet = new Set(now.days.flatMap((d) => d.exercises.map((e) => e.sheetRow.name.cell)));
    if (week.week !== i + 1) return { status: "changed" };
    if (week.heading && (week.heading.label !== now.label || week.heading.cell !== now.cell)) return { status: "changed" };
    // A week with no sheet rows (a block from before rows were tracked) can't be checked: not followed.
    if (week.nameCells.length === 0 || week.nameCells.some((cell) => !inSheet.has(cell))) return { status: "changed" };
  }
  const weeks = sheet.weeks.slice(stored.length);
  if (weeks.length === 0) return { status: "none" };
  // A problem says where it is by the week's heading: "Week 5 › Monday", or "Week 5".
  const labels = weeks.map((w) => w.label);
  const problems = sheet.problems.filter((p) => labels.some((label) => p.where === label || p.where.startsWith(`${label} › `)));
  return { status: "new", weeks, problems };
}

// "Week 5", "Weeks 5–6": how the new weeks are named to the athlete, by their numbers in the block.
export function weeksName(weeks: { week: number }[]): string {
  const first = weeks[0].week, last = weeks[weeks.length - 1].week;
  return first === last ? `Week ${first}` : `Weeks ${first}–${last}`;
}
