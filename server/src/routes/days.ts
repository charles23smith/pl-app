import { and, asc, desc, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { dayExercises, exercises, programDays, programs, sets, sheetRows } from "../db/schema.js";
import {
  blockLayout,
  blockPlace,
  type CalendarDay,
  calendarToday,
  dateOf,
  defaultStartDate,
  type IsoDate,
  missedThisWeek,
  type TodayStatus,
  weekdayName,
} from "../domain/calendar.js";
import { backdownOf } from "../domain/backdown.js";
import { type LastWeekRow, type LoggedSet, lastWeekSets } from "../domain/lastWeek.js";
import { dayNeighbours, lastDay, pickToday } from "../domain/today.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { columnsOf, desiredTexts, isPending, type SetSeparator } from "../sheets/rowSync.js";
import { idParam, todayQuery } from "../schemas.js";
import { type SetRow, setColumns, toSetResponse } from "./setShape.js";

// Mounted behind requireAuth in app.ts.
export const daysRouter = Router();

// Every day response also carries previousDayId / nextDayId (null at either end of the program) and
// todayId (the day /today would open; null once every set is done), so the client can step through days.
// Rest days (#65) are days too: `rest: true`, `day: null`, no exercises.
//
// Which day is today (#72): with a start date and ?today=, the day dated today, rest days included, whatever
// is logged before it (see calendarToday). `todayStatus` says how it was picked: "date", "before" (the block
// hasn't started: Week 1 · Day 1), "finished" (past the last day), "gap" (nothing in the sheet today: the next
// day), "undated" (today's days can't be dated: the first unfinished day) or "progress" (no start date: the
// first unfinished day, never a rest day, as before #72). `missed` lists the training sessions earlier this
// week that aren't fully logged: [{ id, date }].
//
// Dates (#73): each day has `date` ("2026-12-15", null without a start date or for a day that can't be dated),
// `place` ({ week, day } counted from the start date, which is Week 1 · Day 1, in 7-day weeks; null without a
// date or before the start) and `dayOfWeek` (its place in the sheet's week, rest days included). `program`
// says when the block starts: { id, startsOn, startWeekday ("Wednesday": the sheet's first day; null: the
// block can't have dates), suggestedStartsOn, fromSheet (imported from a sheet: its tab can be checked for
// new weeks, #108), weeks (how many the block has) }.
// Pass ?today=2026-12-15 (the phone's date) to get a suggested start date for a block that has none.

// GET /days/today
//   200 → today's day with its exercises and sets
//   204 → the user has a program, but every set is done (only when Today goes by progress, not dates)
//   404 → the user has no program yet
daysRouter.get("/today", async (req, res) => {
  const { today } = todayQuery.parse(req.query);
  const program = await currentProgram(currentUser(req).id);
  const summaries = await daySummaries(program.id);
  const { id: todayId } = whichToday(summaries, program, today);
  if (todayId === null) {
    res.status(204).end();
    return;
  }
  res.json(await dayResponse(todayId, summaries, program, today));
});

// GET /days/last → the current program's last day, to look back once the program is complete.
//   404 → no program yet, or a program with no sets
// Declared before /:id so "last" isn't read as an id.
daysRouter.get("/last", async (req, res) => {
  const { today } = todayQuery.parse(req.query);
  const program = await currentProgram(currentUser(req).id);
  const summaries = await daySummaries(program.id);
  const lastId = lastDay(summaries);
  if (lastId === null) throw new HttpError(404, "This program has no sets.");
  res.json(await dayResponse(lastId, summaries, program, today));
});

// GET /days/:id → any day of one of the user's programs, logged or not, rest days included.
//   404 → no such day, someone else's, or a training day with no sets
daysRouter.get("/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { today } = todayQuery.parse(req.query);
  // Ownership is part of the query: another user's day looks exactly like a missing one.
  const [owned] = await db
    .select({ id: programs.id, startsOn: programs.startsOn, spreadsheetId: programs.spreadsheetId })
    .from(programDays)
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(and(eq(programDays.id, id), eq(programs.userId, currentUser(req).id)));
  if (!owned) throw new HttpError(404, "Day not found");
  // Neighbours come from the day's own program, so stepping never jumps into another block.
  res.json(await dayResponse(id, await daySummaries(owned.id), owned, today));
});

type Program = { id: number; startsOn: IsoDate | null; spreadsheetId: string | null };

// Current program = the user's most recently created one. Scoping by user id here is what keeps
// every later query to this user's data (they only use ids that came from this program).
async function currentProgram(userId: number): Promise<Program> {
  const [program] = await db
    .select({ id: programs.id, startsOn: programs.startsOn, spreadsheetId: programs.spreadsheetId })
    .from(programs)
    .where(eq(programs.userId, userId))
    .orderBy(desc(programs.createdAt), desc(programs.id))
    .limit(1);
  if (!program) throw new HttpError(404, "No program found. Import your program first.");
  return program;
}

// Today's day: by date when the block has a start date and the phone sent its date, else by progress.
function whichToday(summaries: CalendarDay[], program: Program, today?: IsoDate): { id: number | null; status: TodayStatus | "progress" } {
  const byDate = today ? calendarToday(summaries, blockLayout(summaries), program.startsOn, today) : null;
  if (byDate === null) return { id: pickToday(summaries), status: "progress" };
  return byDate.id === null ? { id: pickToday(summaries), status: byDate.status } : byDate;
}

// One row per day of the program with how many sets it has and how many are unfinished.
export function daySummaries(programId: number): Promise<CalendarDay[]> {
  return db
    .select({
      id: programDays.id,
      week: programDays.week,
      position: programDays.position,
      rest: programDays.rest,
      name: programDays.name,
      totalSets: sql<number>`count(${sets.id})::int`,
      incompleteSets: sql<number>`(count(${sets.id}) filter (where ${sets.completedAt} is null))::int`,
    })
    .from(programDays)
    .leftJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .leftJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .where(eq(programDays.programId, programId))
    .groupBy(programDays.id);
}

// The whole day plus where it sits in the program and on the calendar. `summaries` must be this day's program.
async function dayResponse(dayId: number, summaries: CalendarDay[], program: Program, today?: IsoDate) {
  const neighbours = dayNeighbours(summaries, dayId);
  if (!neighbours) throw new HttpError(404, "Day not found"); // a training day with no sets: nothing to show
  const layout = blockLayout(summaries);
  const date = dateOf(layout, program.startsOn, dayId);
  const picked = whichToday(summaries, program, today);
  const where = {
    ...neighbours,
    todayId: picked.id,
    todayStatus: picked.status,
    missed: today ? missedThisWeek(summaries, layout, program.startsOn, today) : [],
    date,
    place: blockPlace(program.startsOn, date),
    dayOfWeek: summaries.find((d) => d.id === dayId)!.position,
    program: {
      id: program.id,
      startsOn: program.startsOn,
      startWeekday: layout.startWeekday === null ? null : weekdayName(layout.startWeekday),
      suggestedStartsOn: program.startsOn === null && today ? defaultStartDate(summaries, layout, today) : null,
      fromSheet: program.spreadsheetId !== null, // its tab can be checked for new weeks (#108)
      weeks: Math.max(...summaries.map((d) => d.week)), // how many weeks the block has
    },
  };

  if (summaries.find((d) => d.id === dayId)?.rest) {
    const [rest] = await db.select(dayColumns).from(programDays).where(eq(programDays.id, dayId));
    return { ...rest, exercises: [], ...where };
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
      topRowId: dayExercises.topRowId,
      topSetNo: dayExercises.topSetNo,
      exercise: { id: exercises.id, name: exercises.name, category: exercises.category, categoryUnsure: exercises.categoryUnsure },
      set: setColumns,
      separator: programs.setSeparator,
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
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .innerJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .innerJoin(exercises, eq(exercises.id, dayExercises.exerciseId))
    .leftJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .leftJoin(sheetRows, eq(sheetRows.dayExerciseId, dayExercises.id))
    .where(eq(programDays.id, dayId))
    .orderBy(asc(dayExercises.position), asc(sets.setNo));

  const day = toDayResponse(rows);
  return { ...day, exercises: await withLastWeek(day, program.id), ...where };
}

// Each row gets `lastWeek` (#109): what was logged on the same row last week, per set (null: that set wasn't
// done), or null when there's nothing to show (week 1, a row new this week, nothing done on it last week).
// The same row: same exercise, same sets and reps (see domain/lastWeek.ts). One query for last week's matching
// day. Week 1 doesn't look back into the previous block.
async function withLastWeek(day: ReturnType<typeof toDayResponse>, programId: number) {
  const none = day.exercises.map((e) => ({ ...e, lastWeek: null as (LoggedSet | null)[] | null }));
  if (day.week <= 1 || day.day === null) return none;

  const rows = await db
    .select({
      dayExerciseId: dayExercises.id,
      exerciseId: dayExercises.exerciseId,
      position: dayExercises.position,
      setNo: sets.setNo,
      targetReps: sets.targetReps,
      targetRepsMax: sets.targetRepsMax,
      weight: sets.weight,
      weightText: sets.weightText,
      reps: sets.reps,
      rpe: sets.rpe,
      rpeMax: sets.rpeMax,
      completedAt: sets.completedAt,
    })
    .from(programDays)
    .innerJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .innerJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .where(and(eq(programDays.programId, programId), eq(programDays.week, day.week - 1), eq(programDays.day, day.day)));

  const byRow = new Map<number, LastWeekRow>();
  for (const { completedAt, dayExerciseId, exerciseId, position, targetReps, targetRepsMax, ...set } of rows.sort((a, b) => a.setNo - b.setNo)) {
    const row = byRow.get(dayExerciseId) ?? { dayExerciseId, exerciseId, position, scheme: [], sets: [] };
    row.scheme.push(repsTarget(targetReps, targetRepsMax));
    row.sets.push({ ...set, done: completedAt !== null });
    byRow.set(dayExerciseId, row);
  }
  const found = lastWeekSets(
    day.exercises.map((e) => ({
      dayExerciseId: e.dayExerciseId,
      exerciseId: e.exerciseId,
      position: e.position,
      setNos: e.sets.map((s) => s.setNo),
      scheme: [...e.sets].sort((a, b) => a.setNo - b.setNo).map((s) => repsTarget(s.targetReps, s.targetRepsMax)),
    })),
    [...byRow.values()],
  );
  return none.map((e) => ({ ...e, lastWeek: found.get(e.dayExerciseId) ?? null }));
}

// A set's target reps as one string: "7", "8-10", or "" when the prescription has none
const repsTarget = (reps: number | null, max: number | null) => (reps === null ? "" : max === null || max === reps ? String(reps) : `${reps}-${max}`);

const dayColumns = {
  id: programDays.id,
  week: programDays.week,
  day: programDays.day,
  rest: programDays.rest,
  name: programDays.name,
  note: programDays.note,
};

type Row = {
  day: { id: number; week: number; day: number | null; rest: boolean; name: string; note: string | null };
  dayExerciseId: number;
  position: number;
  coachNote: string | null;
  notes: string | null;
  loggedText: string | null;
  topRowId: number | null;
  topSetNo: number | null;
  exercise: { id: number; name: string; category: string; categoryUnsure: boolean };
  set: SetRow | null;
  separator: string; // between sets in the sheet: "/" or ", " (#64)
  // The row's cells in the coach's sheet as the app last knew them (#56); null if it isn't from a sheet.
  sheet: {
    weightText: string;
    weightWritten: boolean;
    rpeText: string;
    rpeWritten: boolean;
    notesText: string | null; // null: the tab has no Notes column (#64)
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
    categoryUnsure: boolean;
    position: number;
    coachNote: string | null;
    notes: string | null;
    loggedText: string | null;
    sets: ReturnType<typeof toSetResponse>[];
    known: Row["sheet"];
    topRowId: number | null;
    topSetNo: number | null;
  }>();

  for (const row of rows) {
    let entry = exercisesById.get(row.dayExerciseId);
    if (!entry) {
      entry = {
        dayExerciseId: row.dayExerciseId,
        exerciseId: row.exercise.id,
        name: row.exercise.name,
        category: row.exercise.category,
        categoryUnsure: row.exercise.categoryUnsure,
        position: row.position,
        coachNote: row.coachNote,
        notes: row.notes,
        loggedText: row.loggedText,
        sets: [],
        known: row.sheet,
        topRowId: row.topRowId,
        topSetNo: row.topSetNo,
      };
      exercisesById.set(row.dayExerciseId, entry);
    }
    if (row.set) entry.sets.push(toSetResponse(row.set));
  }

  // The day's rows as the backdown rules see them (#66): a row's prescription is its sets'.
  const dayRows = [...exercisesById.values()].map((e) => ({ id: e.dayExerciseId, position: e.position, name: e.name, category: e.category, prescription: e.sets[0]?.prescription ?? null }));

  const exercises = [...exercisesById.values()].map(({ known, topRowId, topSetNo, ...exercise }) => ({
    ...exercise,
    // A %-backdown row's top set and its %, or null (#66).
    backdown: backdownOf(dayRows, { ...dayRows.find((r) => r.id === exercise.dayExerciseId)!, topRowId, topSetNo }),
    // Is the coach's sheet behind this row? From what the app last wrote, without asking Google (#56).
    sheet: known && {
      pending: isPending(
        {
          weight: { text: known.weightText, written: known.weightWritten },
          rpe: { text: known.rpeText, written: known.rpeWritten },
          notes: { text: known.notesText ?? "", written: known.notesWritten },
        },
        desiredTexts(exercise.sets, exercise.notes, rows[0].separator as SetSeparator),
        exercise.sets.length,
        columnsOf(known.notesText !== null),
      ),
    },
  }));
  return { ...rows[0].day, exercises };
}
