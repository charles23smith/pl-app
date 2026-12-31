import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { dayExercises, exercises, programDays, programs, programWeeks, sets, sheetRows } from "../db/schema.js";
import type { Category } from "../defaults.js";
import type { IsoDate } from "../domain/calendar.js";
import type { ImportedExercise, ImportedWeek } from "../domain/parseProgram.js";
import { weightOrText } from "../domain/weightText.js";
import type { ResolvedCategories } from "./importCategories.js";
import type { ProgramPreview } from "./preview.js";

// Saving a previewed block (#44): one new program, so older blocks and everything logged in them are kept.

export type ImportSource = { spreadsheetId: string; tabId: number; tabTitle: string };

export type ImportResult = { programId: number; weeks: number; days: number; exercises: number; sets: number; doneSets: number };

// Everything in ONE transaction: a failure halfway leaves no half-imported program behind.
// Rows are inserted a level at a time (all days, then all exercises, then all sets): a handful of inserts, not 100s.
export async function saveImport(
  userId: number,
  source: ImportSource,
  preview: ProgramPreview,
  resolved: ResolvedCategories,
  startsOn: IsoDate | null = null, // the date of Week 1's first day (#73)
): Promise<ImportResult> {
  return db.transaction(async (tx) => {
    const exerciseIds = await exerciseIdsFor(tx, userId, preview.exercises, resolved);

    // The program, named after the tab.
    const [program] = await tx
      .insert(programs)
      .values({
        userId,
        name: source.tabTitle,
        spreadsheetId: source.spreadsheetId,
        sheetTabId: source.tabId,
        sheetTabTitle: source.tabTitle,
        keywordMisses: resolved.keywordMisses,
        categoryCorrections: 0, // counted from here on, as categories are changed (#97)
        startsOn,
        setSeparator: preview.layout === "stacked" ? ", " : "/", // #64
      })
      .returning({ id: programs.id });

    const saved = await insertWeeks(tx, program.id, preview.weeks, exerciseIds, resolved);
    return { programId: program.id, weeks: preview.weeks.length, exercises: preview.exercises.length, ...saved };
  });
}

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// The user's exercise id for each name (lowercased): their own, matched by name in any case (its category
// stays), or created with the resolved category (#97).
export async function exerciseIdsFor(tx: Tx, userId: number, wanted: { name: string }[], resolved: ResolvedCategories): Promise<Map<string, number>> {
  const existing = await tx.select({ id: exercises.id, name: exercises.name }).from(exercises).where(eq(exercises.userId, userId));
  const exerciseIds = new Map<string, number>();
  const toCreate: { userId: number; name: string; category: Category; categoryUnsure: boolean }[] = [];
  for (const e of wanted) {
    const key = e.name.toLowerCase();
    const found = existing.find((x) => x.name.toLowerCase() === key);
    if (found) exerciseIds.set(key, found.id);
    else toCreate.push({ userId, name: e.name, category: resolved.byName.get(key)!, categoryUnsure: resolved.unsure.has(key) });
  }
  if (toCreate.length > 0) {
    const created = await tx.insert(exercises).values(toCreate).returning({ id: exercises.id, name: exercises.name });
    for (const c of created) exerciseIds.set(c.name.toLowerCase(), c.id);
  }
  return exerciseIds;
}

// Weeks of a block into a program: their headings, days (rest days included), each day's rows, their sets
// with what's already logged in the sheet, and where each row is in the sheet. Used by the import, and to
// add the coach's new weeks to a block (#108): the weeks carry their own numbers.
export async function insertWeeks(
  tx: Tx,
  programId: number,
  weeks: ImportedWeek[],
  exerciseIds: Map<string, number>,
  resolved: ResolvedCategories,
): Promise<{ days: number; sets: number; doneSets: number }> {
  const now = new Date();

  // 1. Each week's heading and where it is (#108): how new weeks are told apart from weeks that moved.
  await tx.insert(programWeeks).values(weeks.map((w) => ({ programId, week: w.week, label: w.label, cell: w.cell })));

  // 2. Days, rest days included (#65). Returned rows are matched back by (week, day), never by their
  //    order in the result. Rest days have no day number and nothing else refers to them.
  const days = weeks.flatMap((w) => w.days.map((d) => ({ week: w.week, ...d })));
  const restDays = weeks.flatMap((w) => w.restDays.map((r) => ({ week: w.week, ...r })));
  const dayRows = await tx
    .insert(programDays)
    .values([
      ...days.map((d) => ({ programId, week: d.week, day: d.day, position: d.position, name: d.name, note: d.note })),
      ...restDays.map((r) => ({ programId, week: r.week, day: null, position: r.position, rest: true, name: r.name, note: r.note })),
    ])
    .returning({ id: programDays.id, week: programDays.week, day: programDays.day });
  const dayId = (week: number, day: number) => dayRows.find((r) => r.week === week && r.day === day)!.id;

  // An accessory's Weight cell that isn't numbers is its weight, as text (#84). On a main lift it's a note,
  // as before: main lifts need numbers.
  const textWeight = (e: ImportedExercise) => e.weightText !== null && resolved.byName.get(e.name.toLowerCase()) === "accessory";

  // 3. The exercises of each day, in sheet order.
  const slots = days.flatMap((d) => d.exercises.map((e, i) => ({ dayId: dayId(d.week, d.day), position: i + 1, exercise: e })));
  if (slots.length === 0) return { days: days.length, sets: 0, doneSets: 0 };
  const slotRows = await tx
    .insert(dayExercises)
    .values(
      slots.map((s) => ({
        dayId: s.dayId,
        exerciseId: exerciseIds.get(s.exercise.name.toLowerCase())!,
        position: s.position,
        coachNote: s.exercise.note,
        notes: joined(s.exercise.comments, " · ")?.slice(0, NOTES_MAX) ?? null,
        loggedText: joined(
          textWeight(s.exercise) || s.exercise.weightText === null ? s.exercise.loggedText : [s.exercise.weightText, ...s.exercise.loggedText],
          "; ",
        ),
      })),
    )
    .returning({ id: dayExercises.id, dayId: dayExercises.dayId, position: dayExercises.position });
  const slotId = (day: number, position: number) => slotRows.find((r) => r.dayId === day && r.position === position)!.id;

  // 4. Sets, with what's already logged in the sheet.
  const setRows = slots.flatMap((s) =>
    s.exercise.sets.map((set) => ({
      ...(textWeight(s.exercise) && set.weightText !== null ? weightOrText(set.weightText) : { weight: set.weight, weightText: null }),
      dayExerciseId: slotId(s.dayId, s.position),
      setNo: set.setNo,
      prescription: set.prescription,
      targetReps: set.repsMin,
      targetRepsMax: set.repsMax,
      targetRpe: set.rpeMin,
      targetRpeMax: set.rpeMax,
      targetWeight: set.targetWeight,
      rpe: set.rpe,
      rpeMax: set.loggedRpeMax,
      completedAt: set.done ? now : null,
      sheetCell: set.cell,
    })),
  );
  if (setRows.length > 0) await tx.insert(sets).values(setRows);

  // 5. Where each row is in the sheet, and what its cells held: logging a row writes back there (#56).
  await tx.insert(sheetRows).values(
    slots.map((s) => {
      const r = s.exercise.sheetRow;
      return {
        dayExerciseId: slotId(s.dayId, s.position),
        nameCell: r.name.cell,
        nameText: r.name.text,
        prescribedCell: r.prescribed.cell,
        prescribedText: r.prescribed.text,
        loadCell: r.load?.cell ?? null,
        loadText: r.load?.text ?? null,
        weightCell: r.weight.cell,
        weightText: r.weight.text,
        rpeCell: r.rpe.cell,
        rpeText: r.rpe.text,
        notesCell: r.notes?.cell ?? null,
        notesText: r.notes?.text ?? null,
      };
    }),
  );

  return { days: days.length, sets: setRows.length, doneSets: setRows.filter((s) => s.completedAt !== null).length };
}

// Notes are capped in the database too (see schema.ts); a longer Notes cell is cut, not refused.
export const NOTES_MAX = 2000;

// Merged rows each had their own Notes cell: kept together, in row order.
function joined(parts: string[], separator: string): string | null {
  return parts.length > 0 ? parts.join(separator) : null;
}
