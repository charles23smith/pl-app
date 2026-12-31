import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { exercises } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { buildPreview } from "./preview.js";
import { type SheetsApi, visibleTabs } from "./sheetsApi.js";

// Reads a tab and parses it, with the user's saved categories. Shared by the import (preview and save) and
// the check for new weeks (#108): each reads the sheet itself rather than trusting what the browser sends.
//   404 → the tab isn't in the spreadsheet any more (Google's own 404 for the spreadsheet comes through as is)
export async function readTab(sheets: SheetsApi, accessToken: string, userId: number, spreadsheetId: string, tabId: number) {
  const spreadsheet = await sheets.getSpreadsheet(accessToken, spreadsheetId);
  const tab = visibleTabs(spreadsheet.tabs).find((t) => t.id === tabId);
  if (!tab) throw new HttpError(404, "That tab isn't in the spreadsheet any more. Choose the block again.");

  const [values, saved] = await Promise.all([
    sheets.getValues(accessToken, spreadsheet.id, tab.title),
    db.select({ name: exercises.name, category: exercises.category }).from(exercises).where(eq(exercises.userId, userId)),
  ]);
  const preview = buildPreview(values, new Map(saved.map((e) => [e.name.toLowerCase(), e.category])));
  return { spreadsheet, tab, preview };
}
