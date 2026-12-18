import { and, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db } from "../db/index.js";
import { categoryEnum, dayExercises, exercises, programDays, programs, sets } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { idParam } from "../schemas.js";

// Mounted after requireAuth in app.ts.
export const exercisesRouter = Router();

const MAX_RECENT_WEIGHTS = 8;

// GET /exercises/:id/recent-weights
//   200 → { weights: (number | string)[] }: up to 8 distinct weights, most recently used first ([] if no
//         history). An accessory's weight written as text (#84) is a string: [40, "stack 12", 35].
//   404 → no such exercise, or it belongs to another user
//
// Derived from `sets` on every request rather than kept in a cache table: it can't go stale when
// a set is edited or un-completed, and it's cheap (indexed on day_exercises.exercise_id).
exercisesRouter.get("/:id/recent-weights", async (req, res) => {
  const user = currentUser(req);
  const { id } = idParam.parse(req.params);

  // Separate ownership check so "not yours / doesn't exist" (404) differs from "no history yet" ([]).
  const [exercise] = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(and(eq(exercises.id, id), eq(exercises.userId, user.id)));
  if (!exercise) throw new HttpError(404, "Exercise not found");

  // One row per distinct weight (a number or a text), with the last time it was used. GROUP BY + MAX rather than
  // SELECT DISTINCT ... ORDER BY completed_at, which Postgres rejects (can't sort by a column
  // that isn't selected). The join up to programs.user_id is a second ownership guard.
  const lastUsed = sql`max(${sets.completedAt})`;
  const rows = await db
    .select({ weight: sets.weight, weightText: sets.weightText })
    .from(sets)
    .innerJoin(dayExercises, eq(dayExercises.id, sets.dayExerciseId))
    .innerJoin(programDays, eq(programDays.id, dayExercises.dayId))
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(
      and(
        eq(dayExercises.exerciseId, id),
        eq(programs.userId, user.id),
        isNotNull(sets.completedAt), // only sets actually done
        or(isNotNull(sets.weight), isNotNull(sets.weightText)), // bodyweight sets have no weight to offer
      ),
    )
    .groupBy(sets.weight, sets.weightText)
    // Tie-break on the latest set id: sets logged at the same moment keep a stable, sensible order.
    .orderBy(desc(lastUsed), desc(sql`max(${sets.id})`))
    .limit(MAX_RECENT_WEIGHTS);

  res.json({ weights: rows.map((r) => r.weightText ?? r.weight) });
});

const categoryBody = z.strictObject({ category: z.enum(categoryEnum.enumValues) });

// PATCH /exercises/:id { category }  (#97: changed from the exercise, in the logging sheet)
//   200 → { id, name, category, categoryUnsure: false }. Choosing the category it already has confirms it
//         (clears "Check category"). It belongs to the exercise, so every day and block that has it follows.
//   400 → not one of the four categories
//   404 → no such exercise, or it belongs to another user
//   409 → a main lift for an exercise with weights written as text (#84): main lifts need numbers, and
//         logged sets are never changed to make it fit
//
// Logged sets stay as they are; what's worked out from the category (order, tabs, backdowns) follows on the
// next read of the day. A change is counted on the blocks that have the exercise (programs.category_corrections),
// so it's still known how often the keyword guesses are wrong.
exercisesRouter.patch("/:id", async (req, res) => {
  const user = currentUser(req);
  const { id } = idParam.parse(req.params);
  const body = categoryBody.safeParse(req.body ?? {});
  if (!body.success) throw new HttpError(400, "The category must be squat, bench, deadlift or accessory.");
  const { category } = body.data;

  const saved = await db.transaction(async (tx) => {
    // Locked, so two quick changes are applied one after the other, each counted once.
    const [exercise] = await tx
      .select({ name: exercises.name, category: exercises.category })
      .from(exercises)
      .where(and(eq(exercises.id, id), eq(exercises.userId, user.id)))
      .for("update");
    if (!exercise) throw new HttpError(404, "Exercise not found");

    if (category !== "accessory") {
      const [textSet] = await tx
        .select({ text: sets.weightText })
        .from(sets)
        .innerJoin(dayExercises, eq(dayExercises.id, sets.dayExerciseId))
        .where(and(eq(dayExercises.exerciseId, id), isNotNull(sets.weightText)))
        .limit(1);
      if (textSet) {
        throw new HttpError(
          409,
          `${exercise.name} has weights written as text, like "${textSet.text}". Main lifts need a number in kg.`,
        );
      }
    }

    await tx.update(exercises).set({ category, categoryUnsure: false }).where(eq(exercises.id, id));
    if (category !== exercise.category) {
      const blocks = tx
        .selectDistinct({ id: programDays.programId })
        .from(programDays)
        .innerJoin(dayExercises, eq(dayExercises.dayId, programDays.id))
        .where(eq(dayExercises.exerciseId, id));
      await tx
        .update(programs)
        .set({ categoryCorrections: sql`coalesce(${programs.categoryCorrections}, 0) + 1` })
        .where(and(eq(programs.userId, user.id), inArray(programs.id, blocks)));
    }
    return { id, name: exercise.name, category, categoryUnsure: false };
  });

  res.json(saved);
});
