import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { dayExercises, programDays, programs, sets } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { idParam, patchDayExerciseBody } from "../schemas.js";
import { type SheetDeps, writeRowToSheet } from "../sheets/writeRow.js";
import { setColumns, toSetResponse } from "./setShape.js";

// Mounted after requireAuth in app.ts. `deps`: Google access and the Sheets API, for writing rows back.
export function dayExercisesRouter(deps: SheetDeps) {
  const router = Router();

  // PATCH /day-exercises/:id   body: { notes?: string | null, sets?: [{ id, weight, reps, rpe, completed }] }
  // Saves one row of the day (one sheet row, #55) as a whole: its sets and its notes, like the row's
  // Weight, RPE and Notes cells in the coach's sheet. All of it is saved, or none of it.
  //   200 → { dayExerciseId, notes, sets, sheet } (every set of the row, as stored)
  //         sheet: the row was then written to the coach's sheet (#56): { pending, message } — pending if the
  //         sheet is still behind, with why; null if the row isn't from a sheet. A failed write never fails
  //         the save: the app is the record, the sheet a copy.
  //   400 → invalid id or body, or a set that isn't part of this row
  //   404 → no such row, OR it belongs to another user (same answer, so ids can't be probed)
  router.patch("/:id", async (req, res) => {
    const user = currentUser(req);
    const { id } = idParam.parse(req.params);
    const body = patchDayExerciseBody.parse(req.body);

    const result = await db.transaction(async (tx) => {
      // 1. The row, only if this user owns it: day_exercises → program_days → programs.user_id.
      const [row] = await tx
        .select({ id: dayExercises.id, notes: dayExercises.notes })
        .from(dayExercises)
        .innerJoin(programDays, eq(programDays.id, dayExercises.dayId))
        .innerJoin(programs, eq(programs.id, programDays.programId))
        .where(and(eq(dayExercises.id, id), eq(programs.userId, user.id)))
        .for("update", { of: dayExercises }); // two saves of the same row run one after the other
      if (!row) throw new HttpError(404, "Exercise not found");

      // 2. Notes.
      let notes = row.notes;
      if (body.notes !== undefined) {
        await tx.update(dayExercises).set({ notes: body.notes }).where(eq(dayExercises.id, id));
        notes = body.notes;
      }

      // 3. Sets. Every id must be a set of THIS row: the row was checked above, so this is what stops
      //    one request from changing sets elsewhere (the answer is the same whether or not the id exists).
      if (body.sets) {
        const ids = body.sets.map((s) => s.id);
        const inRow = await tx
          .select({ id: sets.id })
          .from(sets)
          .where(and(eq(sets.dayExerciseId, id), inArray(sets.id, ids)));
        if (inRow.length !== ids.length) throw new HttpError(400, "Every set must belong to this exercise");

        // One UPDATE per set: a row has a handful of sets, and the transaction makes them one save.
        for (const s of body.sets) {
          await tx
            .update(sets)
            .set({
              weight: s.weight,
              reps: s.reps,
              rpe: s.rpe,
              // Keep the original time if it was already done, so editing a finished set doesn't rewrite history.
              completedAt: s.completed ? sql`coalesce(${sets.completedAt}, now())` : null,
            })
            .where(eq(sets.id, s.id));
        }
      }

      const saved = await tx.select(setColumns).from(sets).where(eq(sets.dayExerciseId, id)).orderBy(asc(sets.setNo));
      return { dayExerciseId: id, notes, sets: saved.map(toSetResponse) };
    });

    // After the save has committed, so the sheet is written from what's stored.
    const sheet = await writeRowToSheet(deps, user.id, id);
    res.json({ ...result, sheet });
  });

  // POST /day-exercises/:id/sheet → writes the row to the sheet again ("Write to sheet").
  //   200 → { sheet }   404 → no such row, or another user's
  router.post("/:id/sheet", async (req, res) => {
    const { id } = idParam.parse(req.params);
    res.json({ sheet: await writeRowToSheet(deps, currentUser(req).id, id) });
  });

  return router;
}
