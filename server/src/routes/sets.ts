import { and, eq, inArray, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";
import { Router } from "express";
import { db } from "../db/index.js";
import { dayExercises, programDays, programs, sets } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { idParam, patchSetBody } from "../schemas.js";
import { setColumns, toSetResponse } from "./setShape.js";

// Mounted after requireAuth in app.ts.
export const setsRouter = Router();

// PATCH /sets/:id   body: { weight?, reps?, rpe?, completed? }  (at least one)
//   200 → the updated set
//   400 → invalid id or body
//   404 → no such set, OR it belongs to another user (same answer, so ids can't be probed)
setsRouter.patch("/:id", async (req, res) => {
  const user = currentUser(req);
  const { id } = idParam.parse(req.params);
  const body = patchSetBody.parse(req.body);

  // Only fields present in the body change. undefined = leave alone, null = clear.
  const changes: PgUpdateSetSource<typeof sets> = {};
  if (body.weight !== undefined) {
    changes.weight = body.weight;
    changes.weightText = null; // a number replaces an accessory's weight text (#84)
  }
  if (body.reps !== undefined) changes.reps = body.reps;
  if (body.rpe !== undefined) {
    changes.rpe = body.rpe;
    changes.rpeMax = null; // one RPE replaces a range (#63)
  }
  if (body.completed === true) {
    // Keep the original time if it was already done, so editing a finished set doesn't rewrite history.
    changes.completedAt = sql`coalesce(${sets.completedAt}, now())`;
  } else if (body.completed === false) {
    changes.completedAt = null;
  }

  // The ids of every set-group (day_exercise) this user owns: sets → day_exercises → program_days → programs.
  const ownedDayExercises = db
    .select({ id: dayExercises.id })
    .from(dayExercises)
    .innerJoin(programDays, eq(programDays.id, dayExercises.dayId))
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(eq(programs.userId, user.id));

  // Ownership check and update in ONE statement: if the set isn't this user's, nothing is updated.
  // (Checking first and updating second would be two round trips and a window for mistakes.)
  const [updated] = await db
    .update(sets)
    .set(changes)
    .where(and(eq(sets.id, id), inArray(sets.dayExerciseId, ownedDayExercises)))
    .returning(setColumns);

  if (!updated) throw new HttpError(404, "Set not found");
  res.json(toSetResponse(updated));
});
