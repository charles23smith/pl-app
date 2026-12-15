import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { dayExercises, exercises, programDays, programs, sets, sheetRows } from "../db/schema.js";
import { type DaySummary, dayNeighbours, lastDay, pickToday, restDaysBefore } from "../domain/today.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { desiredTexts, isPending } from "../sheets/rowSync.js";
import { idParam } from "../schemas.js";
import { type SetRow, setColumns, toSetResponse } from "./setShape.js";

// Mounted behind requireAuth in app.ts.
export const daysRouter = Router();

// Every day response also carries previousDayId / nextDayId (null at either end of the program) and
// todayId (the day /today would open; null once every set is done), so the client can step through days.
// Rest days (#65) are days too: `rest: true`, `day: null`, no exercises. They're stepped through, but
// /today never opens on one. A training day lists the rest days just before it in `restBefore`, when a
// finished day comes before them ("Next: Rest day (Sunday), then Monday").

// GET /days/today
//   200 → today's day with its exercises and sets
//   204 → the user has a program, but every set is done
//   404 → the user has no program yet
daysRouter.get("/today", async (req, res) => {
  const programId = await currentProgramId(currentUser(req).id);
  const summaries = await daySummaries(programId);
  const todayId = pickToday(summaries);
  if (todayId === null) {
    res.status(204).end();
    return;
  }
  res.json(await dayResponse(todayId, summaries));
});

// GET /days/last → the current program's last day, to look back once the program is complete.
//   404 → no program yet, or a program with no sets
// Declared before /:id so "last" isn't read as an id.
daysRouter.get("/last", async (req, res) => {
  const programId = await currentProgramId(currentUser(req).id);
  const summaries = await daySummaries(programId);
  const lastId = lastDay(summaries);
  if (lastId === null) throw new HttpError(404, "This program has no sets.");
  res.json(await dayResponse(lastId, summaries));
});

// GET /days/:id → any day of one of the user's programs, logged or not, rest days included.
//   404 → no such day, someone else's, or a training day with no sets
daysRouter.get("/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  // Ownership is part of the query: another user's day looks exactly like a missing one.
  const [owned] = await db
    .select({ programId: programDays.programId })
    .from(programDays)
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(and(eq(programDays.id, id), eq(programs.userId, currentUser(req).id)));
  if (!owned) throw new HttpError(404, "Day not found");
  // Neighbours come from the day's own program, so stepping never jumps into another block.
  res.json(await dayResponse(id, await daySummaries(owned.programId)));
});

// Current program = the user's most recently created one. Scoping by user id here is what keeps
// every later query to this user's data (they only use ids that came from this program).
async function currentProgramId(userId: number): Promise<number> {
  const [program] = await db
    .select({ id: programs.id })
    .from(programs)
    .where(eq(programs.userId, userId))
    .orderBy(desc(programs.createdAt), desc(programs.id))
    .limit(1);
  if (!program) throw new HttpError(404, "No program found. Import your program first.");
  return program.id;
}

// One row per day of the program with how many sets it has and how many are unfinished.
function daySummaries(programId: number): Promise<DaySummary[]> {
  return db
    .select({
      id: programDays.id,
      week: programDays.week,
      position: programDays.position,
      rest: programDays.rest,
      totalSets: sql<number>`count(${sets.id})::int`,
      incompleteSets: sql<number>`(count(${sets.id}) filter (where ${sets.completedAt} is null))::int`,
    })
    .from(programDays)
    .leftJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .leftJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .where(eq(programDays.programId, programId))
    .groupBy(programDays.id);
}

// The whole day plus where it sits in the program. `summaries` must be this day's program.
async function dayResponse(dayId: number, summaries: DaySummary[]) {
  const neighbours = dayNeighbours(summaries, dayId);
  if (!neighbours) throw new HttpError(404, "Day not found"); // a training day with no sets: nothing to show
  const where = { ...neighbours, todayId: pickToday(summaries) };

  if (summaries.find((d) => d.id === dayId)?.rest) {
    const [rest] = await db.select(dayColumns).from(programDays).where(eq(programDays.id, dayId));
    return { ...rest, exercises: [], restBefore: [], ...where };
  }

  // Load the whole day in ONE query (not one query per exercise), already in display order.
  const rows = await db
    .select({
      day: dayColumns,
      dayExerciseId: dayExercises.id,
      position: dayExercises.position,
      coachNote: dayExercises.coachNote,
      notes: dayExercises.notes,
      loggedText: dayExercises.loggedText,
      exercise: { id: exercises.id, name: exercises.name, category: exercises.category },
      set: setColumns,
      sheet: {
        weightText: sheetRows.weightText,
        weightWritten: sheetRows.weightWritten,
        rpeText: sheetRows.rpeText,
        rpeWritten: sheetRows.rpeWritten,
        notesText: sheetRows.notesText,
        notesWritten: sheetRows.notesWritten,
      },
    })
    .from(programDays)
    .innerJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .innerJoin(exercises, eq(exercises.id, dayExercises.exerciseId))
    .leftJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .leftJoin(sheetRows, eq(sheetRows.dayExerciseId, dayExercises.id))
    .where(eq(programDays.id, dayId))
    .orderBy(asc(dayExercises.position), asc(sets.setNo));

  return { ...toDayResponse(rows), restBefore: await restDaysNamed(restDaysBefore(summaries, dayId)), ...where };
}

const dayColumns = {
  id: programDays.id,
  week: programDays.week,
  day: programDays.day,
  rest: programDays.rest,
  name: programDays.name,
  note: programDays.note,
};

// The rest days' names, in the order given ("Sunday"), so the hint can say which day is rest.
async function restDaysNamed(ids: number[]): Promise<{ id: number; name: string }[]> {
  if (ids.length === 0) return [];
  const rows = await db.select({ id: programDays.id, name: programDays.name }).from(programDays).where(inArray(programDays.id, ids));
  return ids.map((id) => rows.find((r) => r.id === id)!);
}

type Row = {
  day: { id: number; week: number; day: number | null; rest: boolean; name: string; note: string | null };
  dayExerciseId: number;
  position: number;
  coachNote: string | null;
  notes: string | null;
  loggedText: string | null;
  exercise: { id: number; name: string; category: string };
  set: SetRow | null;
  // The row's cells in the coach's sheet as the app last knew them (#56); null if it isn't from a sheet.
  sheet: {
    weightText: string;
    weightWritten: boolean;
    rpeText: string;
    rpeWritten: boolean;
    notesText: string;
    notesWritten: boolean;
  } | null;
};

// Turns flat join rows (one per set) into day → exercises → sets.
// Rows arrive sorted by position then set number, so pushing in order keeps that order.
function toDayResponse(rows: Row[]) {
  const exercisesById = new Map<number, {
    dayExerciseId: number;
    exerciseId: number;
    name: string;
    category: string;
    position: number;
    coachNote: string | null;
    notes: string | null;
    loggedText: string | null;
    sets: ReturnType<typeof toSetResponse>[];
    known: Row["sheet"];
  }>();

  for (const row of rows) {
    let entry = exercisesById.get(row.dayExerciseId);
    if (!entry) {
      entry = {
        dayExerciseId: row.dayExerciseId,
        exerciseId: row.exercise.id,
        name: row.exercise.name,
        category: row.exercise.category,
        position: row.position,
        coachNote: row.coachNote,
        notes: row.notes,
        loggedText: row.loggedText,
        sets: [],
        known: row.sheet,
      };
      exercisesById.set(row.dayExerciseId, entry);
    }
    if (row.set) entry.sets.push(toSetResponse(row.set));
  }

  const exercises = [...exercisesById.values()].map(({ known, ...exercise }) => ({
    ...exercise,
    // Is the coach's sheet behind this row? From what the app last wrote, without asking Google (#56).
    sheet: known && {
      pending: isPending(
        {
          weight: { text: known.weightText, written: known.weightWritten },
          rpe: { text: known.rpeText, written: known.rpeWritten },
          notes: { text: known.notesText, written: known.notesWritten },
        },
        desiredTexts(exercise.sets, exercise.notes),
        exercise.sets.length,
      ),
    },
  }));
  return { ...rows[0].day, exercises };
}
