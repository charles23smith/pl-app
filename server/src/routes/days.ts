import { asc, desc, eq, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { dayExercises, exercises, programDays, programs, sets } from "../db/schema.js";
import { pickToday } from "../domain/today.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";

// Mounted behind requireAuth in app.ts.
export const daysRouter = Router();

// GET /days/today
//   200 → today's day with its exercises and sets
//   204 → the user has a program, but every set is done
//   404 → the user has no program yet
daysRouter.get("/today", async (req, res) => {
  const user = currentUser(req);

  // 1. Current program = the user's most recently created one. Scoping by user id here is what keeps
  //    every later query to this user's data (they only use ids that came from this program).
  const [program] = await db
    .select({ id: programs.id })
    .from(programs)
    .where(eq(programs.userId, user.id))
    .orderBy(desc(programs.createdAt), desc(programs.id))
    .limit(1);
  if (!program) throw new HttpError(404, "No program found. Import your program first.");

  // 2. One row per day with how many sets it has and how many are unfinished.
  const summaries = await db
    .select({
      id: programDays.id,
      week: programDays.week,
      day: programDays.day,
      totalSets: sql<number>`count(${sets.id})::int`,
      incompleteSets: sql<number>`(count(${sets.id}) filter (where ${sets.completedAt} is null))::int`,
    })
    .from(programDays)
    .leftJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .leftJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .where(eq(programDays.programId, program.id))
    .groupBy(programDays.id);

  // 3. Apply the business rule.
  const todayId = pickToday(summaries);
  if (todayId === null) {
    res.status(204).end();
    return;
  }

  // 4. Load the whole day in ONE query (not one query per exercise), already in display order.
  const rows = await db
    .select({
      day: { id: programDays.id, week: programDays.week, day: programDays.day, name: programDays.name },
      dayExerciseId: dayExercises.id,
      position: dayExercises.position,
      exercise: { id: exercises.id, name: exercises.name, category: exercises.category },
      set: {
        id: sets.id,
        setNo: sets.setNo,
        targetReps: sets.targetReps,
        targetRpe: sets.targetRpe,
        targetPct: sets.targetPct,
        weight: sets.weight,
        reps: sets.reps,
        rpe: sets.rpe,
        completedAt: sets.completedAt,
      },
    })
    .from(programDays)
    .innerJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
    .innerJoin(exercises, eq(exercises.id, dayExercises.exerciseId))
    .leftJoin(sets, eq(sets.dayExerciseId, dayExercises.id))
    .where(eq(programDays.id, todayId))
    .orderBy(asc(dayExercises.position), asc(sets.setNo));

  res.json(toDayResponse(rows));
});

type Row = {
  day: { id: number; week: number; day: number; name: string };
  dayExerciseId: number;
  position: number;
  exercise: { id: number; name: string; category: string };
  set: {
    id: number;
    setNo: number;
    targetReps: number | null;
    targetRpe: number | null;
    targetPct: number | null;
    weight: number | null;
    reps: number | null;
    rpe: number | null;
    completedAt: Date | null;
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
    sets: object[];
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
        sets: [],
      };
      exercisesById.set(row.dayExerciseId, entry);
    }
    if (row.set) {
      const { completedAt, ...set } = row.set;
      entry.sets.push({ ...set, completed: completedAt !== null });
    }
  }

  return { ...rows[0].day, exercises: [...exercisesById.values()] };
}
