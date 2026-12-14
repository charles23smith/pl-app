import { HttpError } from "../errors.js";

// The two Google Sheets calls the import needs, as plain REST requests.
// (The official `googleapis` package covers every Google API and is very large; two GETs don't need it.)
// `fetch` is passed in, so tests can check the requests and error handling without the network.

export type SheetTab = {
  id: number; // Google's sheetId: stays the same when the tab is renamed or moved
  title: string;
  index: number; // position in the tab bar, left to right
  hidden: boolean;
};

export type Spreadsheet = { id: string; title: string; tabs: SheetTab[] };

export interface SheetsApi {
  getSpreadsheet(accessToken: string, spreadsheetId: string): Promise<Spreadsheet>;
  // Every cell of one tab as the user sees it ("225/245/245", "3x4@5-6"), row by row.
  // Rows end at their last non-empty cell, so rows have different lengths.
  getValues(accessToken: string, spreadsheetId: string, tabTitle: string): Promise<string[][]>;
}

const BASE = "https://sheets.googleapis.com/v4/spreadsheets";

type SpreadsheetBody = {
  properties?: { title?: string };
  sheets?: { properties?: { sheetId?: number; title?: string; index?: number; hidden?: boolean } }[];
};

export function createSheetsApi(fetchFn: typeof fetch = fetch): SheetsApi {
  async function get<T>(accessToken: string, url: string): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    } catch {
      throw new HttpError(502, "Couldn't reach Google Sheets. Try again.");
    }
    // 403/404: the file doesn't exist, or it was never chosen in the picker. With the drive.file scope
    // the app can only open files the user picked, so both mean "choose it again".
    if (res.status === 403 || res.status === 404) {
      throw new HttpError(404, "Can't open that spreadsheet. Choose it again with Google's picker.");
    }
    if (!res.ok) throw new HttpError(502, "Google Sheets didn't respond. Try again.");
    return (await res.json()) as T;
  }

  return {
    async getSpreadsheet(accessToken, spreadsheetId) {
      // `fields` asks for just the names and tab list, not every cell.
      const fields = "properties.title,sheets.properties(sheetId,title,index,hidden)";
      const body = await get<SpreadsheetBody>(
        accessToken,
        `${BASE}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`,
      );
      const tabs = (body.sheets ?? []).map(({ properties: p = {} }) => ({
        id: p.sheetId ?? 0,
        title: p.title ?? "",
        index: p.index ?? 0,
        hidden: p.hidden === true,
      }));
      return { id: spreadsheetId, title: body.properties?.title ?? "Untitled spreadsheet", tabs };
    },

    async getValues(accessToken, spreadsheetId, tabTitle) {
      // FORMATTED_VALUE: what the cell shows, so "6-6.5" stays text and 137.5 isn't 137.49999.
      const params = new URLSearchParams({ valueRenderOption: "FORMATTED_VALUE", majorDimension: "ROWS" });
      const body = await get<{ values?: unknown[][] }>(
        accessToken,
        `${BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(tabRange(tabTitle))}?${params}`,
      );
      return (body.values ?? []).map((row) => row.map((cell) => (cell == null ? "" : String(cell))));
    },
  };
}

// A whole tab in A1 notation. The name is quoted, with any ' doubled, so names like
// "Block 3 (Jan)" or "Coach's notes" can't be misread as a cell range.
export function tabRange(tabTitle: string): string {
  return `'${tabTitle.replaceAll("'", "''")}'`;
}

// Which tab the import opens on: the current block. Sheets doesn't record when a tab was created,
// so tab order is the only signal. The coach adds each new block as a new tab on the LEFT, so the
// first visible tab is the newest. The user can switch to any other tab.
export function visibleTabs(tabs: SheetTab[]): SheetTab[] {
  return tabs.filter((t) => !t.hidden).sort((a, b) => a.index - b.index);
}

export function defaultTab(tabs: SheetTab[]): SheetTab | null {
  const visible = visibleTabs(tabs);
  return visible[0] ?? null;
}
