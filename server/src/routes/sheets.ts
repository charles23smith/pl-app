import { and, desc, eq, isNotNull } from "drizzle-orm";
import { type Request, Router } from "express";
import { z } from "zod";
import type { GoogleSignInConfig } from "../auth/google.js";
import { db } from "../db/index.js";
import { exercises, programs } from "../db/schema.js";
import type { IsoDate } from "../domain/calendar.js";
import { HttpError } from "../errors.js";
import { currentUser } from "../middleware/requireAuth.js";
import { isoDate, todayQuery } from "../schemas.js";
import { googleAccessToken } from "../sheets/googleAccess.js";
import { blockCalendar, buildPreview, type ProgramPreview } from "../sheets/preview.js";
import { resolveCategories } from "../sheets/importCategories.js";
import { saveImport } from "../sheets/saveImport.js";
import { defaultTab, type SheetsApi, visibleTabs } from "../sheets/sheetsApi.js";

// Importing the program from Google Sheets (#44). Mounted at /sheets, behind requireAuth.
//
//   GET  /sheets/picker → what Google's file picker needs in the browser
//   GET  /sheets/latest → the spreadsheet of the latest imported block, as GET /sheets/:id gives it (#71):
//                         Import opens on its tabs, no picker needed. 204: nothing imported from a sheet yet;
//                         410: the app can't open it any more (deleted, or access removed)
//   GET  /sheets/:id    → the spreadsheet's name and tabs (one tab per training block), and which tab
//                         to open on (the newest block)
//   GET  /sheets/:id/tabs/:tabId/preview → that block parsed into weeks → days → exercises → sets, with
//                         a category per exercise and the cells that couldn't be read. Saves nothing.
//   POST /sheets/:id/tabs/:tabId/import { startsOn } → reads and parses the block again, and saves it
//                         as a new program, each exercise with its saved or guessed category (#97).

// Google's spreadsheet ids are long URL-safe strings; anything else never reaches Google.
const spreadsheetId = z.string().regex(/^[A-Za-z0-9_-]{20,200}$/);
const params = z.strictObject({ spreadsheetId });
const tabParams = z.strictObject({ spreadsheetId, tabId: z.coerce.number().int().min(0) });
// startsOn: the date of Week 1's first day (#73), as chosen on the preview; left out, the suggested one.
// categories: sent by app versions from before #97 (a phone can still have one cached); ignored now.
const importBody = z.strictObject({
  categories: z.unknown().optional(),
  startsOn: isoDate.optional(),
});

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

  // The spreadsheet's name and tabs, for choosing a block.
  async function spreadsheetInfo(accessToken: string, id: string) {
    const spreadsheet = await sheets.getSpreadsheet(accessToken, id);
    const tabs = visibleTabs(spreadsheet.tabs);
    if (tabs.length === 0) throw new HttpError(422, "That spreadsheet has no tabs to import.");
    return {
      id: spreadsheet.id,
      title: spreadsheet.title,
      tabs: tabs.map(({ id, title }) => ({ id, title })),
      defaultTabId: defaultTab(tabs)?.id,
    };
  }

  // Google's picker fails on the iPhone ("The API developer key is invalid", "can't access your Google
  // account": Safari blocks its frame's cookies). It isn't needed for a spreadsheet already imported from:
  // drive.file keeps access to a picked file (it's how logs are written back), so its tabs are listed
  // straight away and the picker is only for a new spreadsheet (#71).
  router.get("/latest", async (req, res) => {
    const { config } = requirePicker();
    const user = currentUser(req);
    const [latest] = await db
      .select({ spreadsheetId: programs.spreadsheetId })
      .from(programs)
      .where(and(eq(programs.userId, user.id), isNotNull(programs.spreadsheetId)))
      .orderBy(desc(programs.createdAt), desc(programs.id))
      .limit(1);
    if (!latest?.spreadsheetId) {
      res.status(204).end();
      return;
    }
    const accessToken = await googleAccessToken(config, user.id);
    try {
      res.json(await spreadsheetInfo(accessToken, latest.spreadsheetId));
    } catch (err) {
      // 404 from Sheets: deleted, unshared, or the app's access to it removed. Choosing it again fixes it.
      if (err instanceof HttpError && err.status === 404) {
        throw new HttpError(410, "pl-app can't open the spreadsheet you imported from last any more: it was deleted, or its access was removed. Choose it again.");
      }
      throw err;
    }
  });

  router.get("/:spreadsheetId", async (req, res) => {
    const { config } = requirePicker();
    const parsed = params.safeParse(req.params);
    if (!parsed.success) throw new HttpError(400, "That isn't a Google spreadsheet id.");

    const accessToken = await googleAccessToken(config, currentUser(req).id);
    res.json(await spreadsheetInfo(accessToken, parsed.data.spreadsheetId));
  });

  // Reads the chosen tab and parses it. Shared by preview and import: the import reads the sheet again
  // rather than trusting a program sent by the browser, so only what's really in the sheet is saved.
  async function readBlock(req: Request) {
    const { config } = requirePicker();
    const parsed = tabParams.safeParse(req.params);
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
    return { user, spreadsheet, tab, preview };
  }

  // GET, not POST: it only reads. The tab is named by its id, which survives the tab being renamed.
  // ?today=2026-12-15 (the phone's date) decides the suggested start date in `calendar`.
  router.get("/:spreadsheetId/tabs/:tabId/preview", async (req, res) => {
    const { today } = todayQuery.parse(req.query);
    const { user, spreadsheet, tab, preview } = await readBlock(req);
    // Importing the same block again starts a fresh copy: say so before it happens.
    const [previous] = await db
      .select({ importedAt: programs.createdAt })
      .from(programs)
      .where(and(eq(programs.userId, user.id), eq(programs.spreadsheetId, spreadsheet.id), eq(programs.sheetTabId, tab.id)))
      .orderBy(desc(programs.createdAt))
      .limit(1);

    res.json({
      spreadsheet: { id: spreadsheet.id, title: spreadsheet.title },
      tab: { id: tab.id, title: tab.title },
      previousImport: previous ?? null,
      ...preview,
      calendar: calendarOf(preview, today),
    });
  });

  router.post("/:spreadsheetId/tabs/:tabId/import", async (req, res) => {
    const body = importBody.safeParse(req.body ?? {});
    if (!body.success) {
      const badDate = body.error.issues.some((i) => i.path[0] === "startsOn");
      throw new HttpError(400, badDate ? "The start date must look like 2026-12-15." : "That isn't an import request.");
    }
    const { user, spreadsheet, tab, preview } = await readBlock(req);

    const calendar = blockCalendar(preview, serverToday());
    const { startsOn = calendar.startsOn } = body.data;
    if (startsOn !== null && calendar.layout.startWeekday === null) {
      throw new HttpError(400, "This block's days don't name weekdays, so it can't have a start date.");
    }

    const resolved = resolveCategories(preview);
    const source = { spreadsheetId: spreadsheet.id, tabId: tab.id, tabTitle: tab.title };
    res.status(201).json(await saveImport(user.id, source, preview, resolved, startsOn));
  });

  return router;
}

// The calendar part of the preview: { startWeekday: "Wednesday" | null, startsOn: "2026-12-16" | null }.
function calendarOf(preview: ProgramPreview, today?: IsoDate) {
  const { startWeekday, startsOn } = blockCalendar(preview, today ?? serverToday());
  return { startWeekday, startsOn };
}

// Only a fallback for a client that doesn't send its date: the server's UTC date can be a day off.
function serverToday(): IsoDate {
  return new Date().toISOString().slice(0, 10);
}
