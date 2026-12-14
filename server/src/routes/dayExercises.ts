import { and, eq, inArray } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { dayExercises, programDays, programs } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { idParam, patchDayExerciseBody } from "../schemas.js";

// Mounted after requireAuth in app.ts.
export const dayExercisesRouter = Router();

// PATCH /day-exercises/:id   body: { notes: string | null }
// The athlete's notes on one exercise for the day, like the sheet's Notes column.
//   200 → { dayExerciseId, notes }
//   400 → invalid id or body
//   404 → no such exercise, OR it belongs to another user (same answer, so ids can't be probed)
dayExercisesRouter.patch("/:id", async (req, res) => {
  const user = currentUser(req);
  const { id } = idParam.parse(req.params);
  const { notes } = patchDayExerciseBody.parse(req.body);

  // The days this user owns: day_exercises → program_days → programs.user_id.
  const ownedDays = db
    .select({ id: programDays.id })
    .from(programDays)
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(eq(programs.userId, user.id));

  // Ownership check and update in one statement, as in PATCH /sets/:id.
  const [updated] = await db
    .update(dayExercises)
    .set({ notes })
    .where(and(eq(dayExercises.id, id), inArray(dayExercises.dayId, ownedDays)))
    .returning({ dayExerciseId: dayExercises.id, notes: dayExercises.notes });

  if (!updated) throw new HttpError(404, "Exercise not found");
  res.json(updated);
});
