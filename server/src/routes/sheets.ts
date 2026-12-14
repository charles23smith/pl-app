import { eq } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import type { GoogleSignInConfig } from "../auth/google.js";
import { db } from "../db/index.js";
import { exercises } from "../db/schema.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { googleAccessToken } from "../sheets/googleAccess.js";
import { buildPreview } from "../sheets/preview.js";
import { defaultTab, type SheetsApi, visibleTabs } from "../sheets/sheetsApi.js";

// Choosing the program spreadsheet (#44). Mounted at /sheets, behind requireAuth.
//
//   GET /sheets/picker → what Google's file picker needs in the browser
//   GET /sheets/:id    → the spreadsheet's name and tabs (one tab per training block), and which tab
//                        to open on (the newest block)
//   GET /sheets/:id/tabs/:tabId/preview → that block parsed into weeks → days → exercises → sets, with a
//                        category per exercise and the cells that couldn't be read. Saves nothing.

// Google's spreadsheet ids are long URL-safe strings; anything else never reaches Google.
const spreadsheetId = z.string().regex(/^[A-Za-z0-9_-]{20,200}$/);
const params = z.strictObject({ spreadsheetId });
const previewParams = z.strictObject({ spreadsheetId, tabId: z.coerce.number().int().min(0) });

export function sheetsRouter(config: GoogleSignInConfig | null, sheets: SheetsApi) {
  const router = Router();

  function requirePicker() {
    if (!config?.picker) throw new HttpError(503, "Importing from Google Sheets isn't set up on this server yet.");
    return { config, picker: config.picker };
  }

  // The picker is Google's own page shown inside ours, so it runs in the browser and must be given an
  // access token. That token is short-lived (about 1 hour) and limited to drive.file; the long-lived
  // refresh token stays on the server. Not cached: picking a file happens once per block.
  router.get("/picker", async (req, res) => {
    const { config, picker } = requirePicker();
    const accessToken = await googleAccessToken(config, currentUser(req).id);
    res.set("Cache-Control", "no-store");
    res.json({ accessToken, apiKey: picker.apiKey, appId: picker.appId });
  });

  router.get("/:spreadsheetId", async (req, res) => {
    const { config } = requirePicker();
    const parsed = params.safeParse(req.params);
    if (!parsed.success) throw new HttpError(400, "That isn't a Google spreadsheet id.");

    const accessToken = await googleAccessToken(config, currentUser(req).id);
    const spreadsheet = await sheets.getSpreadsheet(accessToken, parsed.data.spreadsheetId);
    const tabs = visibleTabs(spreadsheet.tabs);
    if (tabs.length === 0) throw new HttpError(422, "That spreadsheet has no tabs to import.");

    res.json({
      id: spreadsheet.id,
      title: spreadsheet.title,
      tabs: tabs.map(({ id, title }) => ({ id, title })),
      defaultTabId: defaultTab(tabs)?.id,
    });
  });

  // GET, not POST: it only reads. The tab is named by its id, which survives the tab being renamed.
  router.get("/:spreadsheetId/tabs/:tabId/preview", async (req, res) => {
    const { config } = requirePicker();
    const parsed = previewParams.safeParse(req.params);
    if (!parsed.success) throw new HttpError(400, "That isn't a Google spreadsheet tab.");
    const user = currentUser(req);

    const accessToken = await googleAccessToken(config, user.id);
    const spreadsheet = await sheets.getSpreadsheet(accessToken, parsed.data.spreadsheetId);
    const tab = visibleTabs(spreadsheet.tabs).find((t) => t.id === parsed.data.tabId);
    if (!tab) throw new HttpError(404, "That tab isn't in the spreadsheet any more. Choose the block again.");

    const [values, saved] = await Promise.all([
      sheets.getValues(accessToken, spreadsheet.id, tab.title),
      db.select({ name: exercises.name, category: exercises.category }).from(exercises).where(eq(exercises.userId, user.id)),
    ]);
    const preview = buildPreview(values, new Map(saved.map((e) => [e.name.toLowerCase(), e.category])));
    if (preview.weeks.length === 0) {
      throw new HttpError(422, `Nothing to import in "${tab.title}": ${preview.problems[0]?.message ?? "no weeks found."}`);
    }

    res.json({ spreadsheet: { id: spreadsheet.id, title: spreadsheet.title }, tab: { id: tab.id, title: tab.title }, ...preview });
  });

  return router;
}
