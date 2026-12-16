import { and, eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db } from "../db/index.js";
import { programs } from "../db/schema.js";
import { blockLayout } from "../domain/calendar.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { idParam, isoDate } from "../schemas.js";
import { daySummaries } from "./days.js";

// Mounted behind requireAuth in app.ts.
export const programsRouter = Router();

const patchProgramBody = z.strictObject({ startsOn: isoDate });

// PATCH /programs/:id { startsOn: "2026-12-16" } → 200 { id, startsOn }: the date of Week 1's first day (#73),
// any day of the week.
//   400 → not a date
//   404 → no such program, or someone else's
//   409 → the block's days don't name weekdays (a hand-made program), so it can't have dates
programsRouter.patch("/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { startsOn } = patchProgramBody.parse(req.body ?? {});
  // Ownership is part of the query: another user's program looks exactly like a missing one.
  const [owned] = await db
    .select({ id: programs.id })
    .from(programs)
    .where(and(eq(programs.id, id), eq(programs.userId, currentUser(req).id)));
  if (!owned) throw new HttpError(404, "Program not found");

  const layout = blockLayout(await daySummaries(id));
  if (layout.startWeekday === null) throw new HttpError(409, "This block's days don't name weekdays, so it can't have dates.");
  await db.update(programs).set({ startsOn }).where(eq(programs.id, id));
  res.json({ id, startsOn });
});
