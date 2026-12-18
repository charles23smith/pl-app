import { and, asc, eq } from "drizzle-orm";
import type { GoogleSignInConfig } from "../auth/google.js";
import { db } from "../db/index.js";
import { dayExercises, programDays, programs, sets, sheetRows } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { googleAccessToken } from "./googleAccess.js";
import { type Column, columnsOf, desiredTexts, isPending, planRowWrite, type RowKnown, type SetSeparator } from "./rowSync.js";
import { cellRange, type SheetsApi } from "./sheetsApi.js";

// Writes one logged row back to the coach's sheet (#56): called after every save of the row, and by
// "Write to sheet" to try again. The rules for what's safe to write are in rowSync.ts.
//
// The row's sheet_rows record is locked for the whole write (SELECT … FOR UPDATE), and what to write is
// worked out from the database inside that lock. Two quick saves of the same row therefore write one after
// the other, and the last one writes the latest values, never an older save's. Holding a lock during calls to
// Google is fine here: it's one row, and only its own saves wait for it.

// What the client is told. null: the row isn't from a sheet, so there's nothing to show.
export type SheetStatus = { pending: boolean; message: string | null } | null;

export type SheetDeps = { google: GoogleSignInConfig | null; sheets: SheetsApi };

const LABEL: Record<Column, string> = { weight: "Weight", rpe: "RPE", notes: "Notes" };

export async function writeRowToSheet(deps: SheetDeps, userId: number, dayExerciseId: number): Promise<SheetStatus> {
  // Which sheet the row's block came from, checking the row is this user's.
  const [link] = await db
    .select({ spreadsheetId: programs.spreadsheetId, tabId: programs.sheetTabId, separator: programs.setSeparator, notes: dayExercises.notes })
    .from(dayExercises)
    .innerJoin(programDays, eq(programDays.id, dayExercises.dayId))
    .innerJoin(programs, eq(programs.id, programDays.programId))
    .where(and(eq(dayExercises.id, dayExerciseId), eq(programs.userId, userId)));
  if (!link) throw new HttpError(404, "Exercise not found");
  if (link.spreadsheetId === null || link.tabId === null) return null; // not imported from a sheet
  const { spreadsheetId, tabId } = link;

  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(sheetRows).where(eq(sheetRows.dayExerciseId, dayExerciseId)).for("update");
    if (!row) {
      return { pending: true, message: "This block was imported before the app wrote to the sheet. Import it again to write to the sheet." };
    }
    const [current] = await tx.select({ notes: dayExercises.notes }).from(dayExercises).where(eq(dayExercises.id, dayExerciseId));
    const logged = await tx
      .select({ weight: sets.weight, weightText: sets.weightText, rpe: sets.rpe, rpeMax: sets.rpeMax, completedAt: sets.completedAt })
      .from(sets)
      .where(eq(sets.dayExerciseId, dayExerciseId))
      .orderBy(asc(sets.setNo));
    const rowSets = logged.map(({ completedAt, ...s }) => ({ ...s, completed: completedAt !== null }));
    const desired = desiredTexts(rowSets, current.notes, link.separator as SetSeparator);
    const known: RowKnown = {
      nameText: row.nameText,
      prescribedText: row.prescribedText,
      loadText: row.loadText,
      weight: { text: row.weightText, written: row.weightWritten },
      rpe: { text: row.rpeText, written: row.rpeWritten },
      notes: { text: row.notesText ?? "", written: row.notesWritten },
    };
    // A tab without a Notes column (#64): the row's notes stay in the app, and aren't owed to the sheet
    const columns = columnsOf(row.notesCell !== null);
    const notWritten = (message: string) => ({ pending: isPending(known, desired, rowSets.length, columns), message });
    if (!isPending(known, desired, rowSets.length, columns)) return { pending: false, message: null }; // nothing new to write

    if (!deps.google) return notWritten("Not written to the sheet: Google isn't set up on this server.");

    let token: string;
    try {
      token = await googleAccessToken(deps.google, userId);
    } catch (err) {
      const reason = err instanceof HttpError && err.status === 403 ? "sign in with Google again." : "couldn't reach Google.";
      return notWritten(`Not written to the sheet: ${reason}`);
    }

    try {
      const tab = (await deps.sheets.getSpreadsheet(token, spreadsheetId)).tabs.find((t) => t.id === tabId);
      if (!tab) return notWritten("Not written to the sheet: the tab this block came from is gone.");
      const range = (cell: string) => cellRange(tab.title, cell); // by the tab's current name: renaming it is fine

      // Only the cells the row has: no Notes cell, or no Weight in KG cell, means one fewer to read
      const optional = [row.notesCell, row.loadCell].filter((c): c is string => c !== null);
      const [name, prescribed, weight, rpe, ...rest] = await deps.sheets.getCells(token, spreadsheetId, [
        range(row.nameCell),
        range(row.prescribedCell),
        range(row.weightCell),
        range(row.rpeCell),
        ...optional.map(range),
      ]);
      const notes = row.notesCell === null ? "" : rest[0];
      const load = row.loadCell === null ? null : rest[row.notesCell === null ? 0 : 1];
      const plan = planRowWrite(known, desired, { name, prescribed, load, weight, rpe, notes }, rowSets.length, columns);
      if (plan.kind === "moved") {
        return notWritten("Not written to the sheet: this row moved in the sheet. Import the block again.");
      }

      const cellOf: Record<Column, string> = { weight: row.weightCell, rpe: row.rpeCell, notes: row.notesCell ?? "" }; // notes: only with a cell
      await deps.sheets.writeCells(
        token,
        spreadsheetId,
        plan.writes.map((w) => ({ range: range(cellOf[w.column]), text: w.text })),
      );
      await tx
        .update(sheetRows)
        .set({
          weightText: plan.known.weight.text,
          weightWritten: plan.known.weight.written,
          rpeText: plan.known.rpe.text,
          rpeWritten: plan.known.rpe.written,
          notesText: row.notesCell === null ? null : plan.known.notes.text,
          notesWritten: plan.known.notes.written,
        })
        .where(eq(sheetRows.dayExerciseId, dayExerciseId));

      const skipped = plan.skipped.map((c) => LABEL[c]);
      return {
        pending: isPending(plan.known, desired, rowSets.length, columns),
        message:
          skipped.length === 0
            ? null
            : `${skipped.join(" and ")} ${skipped.length === 1 ? "was" : "were"} changed in the sheet, so ${skipped.length === 1 ? "it wasn't" : "they weren't"} overwritten.`,
      };
    } catch (err) {
      if (err instanceof HttpError) return notWritten(`Not written to the sheet: ${err.message}`);
      // Anything unexpected: the row is already saved, so the save must still succeed. Logged for us.
      console.error("Writing a row to the sheet failed", err);
      return notWritten("Not written to the sheet: something went wrong. Try again.");
    }
  });
}
