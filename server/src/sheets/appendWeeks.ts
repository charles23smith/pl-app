import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { dayExercises, programDays, programs, programWeeks, sheetRows } from "../db/schema.js";
import { findNewWeeks, type StoredWeek } from "../domain/newWeeks.js";
import { HttpError } from "../errors.js";
import { resolveCategories } from "./importCategories.js";
import type { ProgramPreview } from "./preview.js";
import { exerciseIdsFor, insertWeeks, type Tx } from "./saveImport.js";

// Adding the coach's new weeks to a block (#108), without importing it again: the same program, start date
// and everything logged; only weeks after the block's last are added.

export const SHEET_CHANGED =
  "The sheet changed in a way the app can't follow: a week already in the app was removed, moved or renamed, or rows were added to it. Import the block again to bring it in.";

// What the app has of each week of the block (see domain/newWeeks.ts): its heading and its rows' name cells.
export async function storedWeeks(q: Tx | typeof db, programId: number): Promise<StoredWeek[]> {
  const [rows, headings] = await Promise.all([
    q
      .select({ week: programDays.week, nameCell: sheetRows.nameCell })
      .from(programDays)
      .leftJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
      .leftJoin(sheetRows, eq(sheetRows.dayExerciseId, dayExercises.id))
      .where(eq(programDays.programId, programId))
      .orderBy(asc(programDays.week)),
    q.select({ week: programWeeks.week, label: programWeeks.label, cell: programWeeks.cell }).from(programWeeks).where(eq(programWeeks.programId, programId)),
  ]);
  const weeks = Math.max(0, ...rows.map((r) => r.week));
  return Array.from({ length: weeks }, (_, i) => {
    const heading = headings.find((h) => h.week === i + 1);
    return {
      week: i + 1,
      heading: heading ? { label: heading.label, cell: heading.cell } : null,
      nameCells: rows.filter((r) => r.week === i + 1 && r.nameCell !== null).map((r) => r.nameCell!),
    };
  });
}

export type AppendResult = { weeks: { week: number; label: string }[]; days: number; exercises: number; sets: number; doneSets: number };

// One transaction, with the program row locked: two taps on "Add it" at once can't add week 5 twice (the
// second finds nothing new). The weeks are checked again here, against the sheet just read.
//   409 → nothing new to add, or the sheet no longer lines up with the block
export async function appendWeeks(userId: number, programId: number, sheet: ProgramPreview): Promise<AppendResult> {
  return db.transaction(async (tx) => {
    await tx.select({ id: programs.id }).from(programs).where(and(eq(programs.id, programId), eq(programs.userId, userId))).for("update");
    const found = findNewWeeks(await storedWeeks(tx, programId), sheet);
    if (found.status === "changed") throw new HttpError(409, SHEET_CHANGED);
    if (found.status === "none") throw new HttpError(409, "There are no new weeks in the sheet to add.");

    // Only the new weeks' exercises: categories as on import (#97), kept if known, guessed otherwise.
    const names = new Set(found.weeks.flatMap((w) => w.days.flatMap((d) => d.exercises.map((e) => e.name.toLowerCase()))));
    const added: ProgramPreview = { ...sheet, weeks: found.weeks, exercises: sheet.exercises.filter((e) => names.has(e.name.toLowerCase())) };
    const resolved = resolveCategories(added);
    const exerciseIds = await exerciseIdsFor(tx, userId, added.exercises, resolved);
    const saved = await insertWeeks(tx, programId, found.weeks, exerciseIds, resolved);
    if (resolved.keywordMisses > 0) {
      await tx
        .update(programs)
        .set({ keywordMisses: sql`coalesce(${programs.keywordMisses}, 0) + ${resolved.keywordMisses}` })
        .where(eq(programs.id, programId));
    }
    return { weeks: found.weeks.map((w) => ({ week: w.week, label: w.label })), exercises: names.size, ...saved };
  });
}
