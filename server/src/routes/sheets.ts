import { Router } from "express";
import { z } from "zod";
import type { GoogleSignInConfig } from "../auth/google.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { googleAccessToken } from "../sheets/googleAccess.js";
import { defaultTab, type SheetsApi, visibleTabs } from "../sheets/sheetsApi.js";

// Choosing the program spreadsheet (#44). Mounted at /sheets, behind requireAuth.
//
//   GET /sheets/picker → what Google's file picker needs in the browser
//   GET /sheets/:id    → the spreadsheet's name and tabs (one tab per training block), and which tab
//                        to open on (the newest block)

// Google's spreadsheet ids are long URL-safe strings; anything else never reaches Google.
const params = z.strictObject({ spreadsheetId: z.string().regex(/^[A-Za-z0-9_-]{20,200}$/) });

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

  return router;
}
