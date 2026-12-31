import { and, eq } from "drizzle-orm";
import { type Request, Router } from "express";
import type { GoogleSignInConfig } from "../auth/google.js";
import { db } from "../db/index.js";
import { programs } from "../db/schema.js";
import { findNewWeeks } from "../domain/newWeeks.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { idParam } from "../schemas.js";
import { appendWeeks, storedWeeks } from "../sheets/appendWeeks.js";
import { googleAccessToken } from "../sheets/googleAccess.js";
import { resolveCategories } from "../sheets/importCategories.js";
import { readTab } from "../sheets/readTab.js";
import type { SheetsApi } from "../sheets/sheetsApi.js";

// The coach's new weeks in a block's tab (#108). Mounted at /programs, behind requireAuth.
//
//   GET  /programs/:id/new-weeks → reads the block's tab and says what's new. Saves nothing.
//        200 { status: "none" }      the tab has no weeks the block doesn't
//            { status: "changed" }   the weeks already in the app don't line up with the tab any more
//            { status: "new", weeks: [{ week, label }], days, exercises, problems: [{ cell, where, message }] }
//              days / exercises: training days and rows in the new weeks; problems: their rows that can't be read
//   POST /programs/:id/new-weeks → reads the tab again, checks again, and adds the new weeks to the block.
//        201 { weeks: [{ week, label }], days, exercises, sets, doneSets }
//        409 nothing new to add, or the tab no longer lines up (then the full import is the way)
//   Both: 404 no such program, or someone else's · 409 a block not imported from a sheet · 410 the tab or
//         spreadsheet can't be opened any more · 503 Google Sheets isn't set up on this server
export function newWeeksRouter(config: GoogleSignInConfig | null, sheets: SheetsApi) {
  const router = Router();

  async function readBlockTab(req: Request) {
    if (!config) throw new HttpError(503, "Google Sheets isn't set up on this server yet.");
    const { id } = idParam.parse(req.params);
    const user = currentUser(req);
    // Ownership is part of the query: another user's program looks exactly like a missing one.
    const [program] = await db
      .select({ id: programs.id, spreadsheetId: programs.spreadsheetId, tabId: programs.sheetTabId })
      .from(programs)
      .where(and(eq(programs.id, id), eq(programs.userId, user.id)));
    if (!program) throw new HttpError(404, "Program not found");
    if (program.spreadsheetId === null || program.tabId === null) throw new HttpError(409, "This block wasn't imported from a sheet.");

    const accessToken = await googleAccessToken(config, user.id);
    try {
      const { preview } = await readTab(sheets, accessToken, user.id, program.spreadsheetId, program.tabId);
      return { user, program, preview };
    } catch (err) {
      // The spreadsheet deleted or its access removed (Google's 404), or the tab deleted (readTab's)
      if (err instanceof HttpError && err.status === 404) {
        throw new HttpError(410, "pl-app can't open this block's tab any more: it was deleted, or the spreadsheet's access was removed.");
      }
      throw err;
    }
  }

  router.get("/:id/new-weeks", async (req, res) => {
    const { program, preview } = await readBlockTab(req);
    const found = findNewWeeks(await storedWeeks(db, program.id), preview);
    if (found.status !== "new") {
      res.json({ status: found.status });
      return;
    }
    // A Weight cell that's text is only a problem on a main lift (#84): on an accessory it's the weight.
    const { byName } = resolveCategories(preview);
    const problems = found.problems.filter((p) => !(p.textWeightFor && byName.get(p.textWeightFor.toLowerCase()) === "accessory"));
    res.json({
      status: "new",
      weeks: found.weeks.map((w) => ({ week: w.week, label: w.label })),
      days: found.weeks.reduce((n, w) => n + w.days.length, 0),
      exercises: found.weeks.reduce((n, w) => n + w.days.reduce((m, d) => m + d.exercises.length, 0), 0),
      problems: problems.map(({ cell, where, message }) => ({ cell, where, message })),
    });
  });

  router.post("/:id/new-weeks", async (req, res) => {
    const { user, program, preview } = await readBlockTab(req);
    res.status(201).json(await appendWeeks(user.id, program.id, preview));
  });

  return router;
}
