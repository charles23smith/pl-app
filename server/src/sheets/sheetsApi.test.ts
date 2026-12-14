import { describe, expect, it } from "vitest";
import { HttpError } from "../errors.js";
import { createSheetsApi, defaultTab, type SheetTab, tabRange, visibleTabs } from "./sheetsApi.js";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-";

// A fake fetch that records the request and answers with a fixed status and body.
function fakeFetch(status: number, body: unknown = {}) {
  const calls: { url: string; auth: string | null }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), auth: new Headers(init?.headers).get("Authorization") });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { fn, calls };
}

const tab = (id: number, title: string, index: number, hidden = false): SheetTab => ({ id, title, index, hidden });

describe("getSpreadsheet", () => {
  it("asks only for the title and tab list, with the user's token", async () => {
    const { fn, calls } = fakeFetch(200, {
      properties: { title: "Charles - Block 4" },
      sheets: [{ properties: { sheetId: 0, title: "Block 1", index: 0 } }, { properties: { sheetId: 77, title: "Block 2", index: 1, hidden: true } }],
    });
    const result = await createSheetsApi(fn).getSpreadsheet("token-123", ID);

    expect(calls[0].auth).toBe("Bearer token-123");
    expect(decodeURIComponent(calls[0].url)).toBe(
      `https://sheets.googleapis.com/v4/spreadsheets/${ID}?fields=properties.title,sheets.properties(sheetId,title,index,hidden)`,
    );
    expect(result).toEqual({
      id: ID,
      title: "Charles - Block 4",
      tabs: [tab(0, "Block 1", 0), tab(77, "Block 2", 1, true)],
    });
  });

  it.each([403, 404])("Google %i (not picked, or deleted) → 404 asking to pick it again", async (status) => {
    const { fn } = fakeFetch(status);
    const err = await createSheetsApi(fn).getSpreadsheet("t", ID).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(err).toMatchObject({ status: 404, message: expect.stringContaining("picker") });
  });

  it.each([401, 429, 500, 503])("Google %i → 502", async (status) => {
    const { fn } = fakeFetch(status);
    await expect(createSheetsApi(fn).getSpreadsheet("t", ID)).rejects.toMatchObject({ status: 502 });
  });

  it("network failure → 502", async () => {
    const fn = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await expect(createSheetsApi(fn).getSpreadsheet("t", ID)).rejects.toMatchObject({ status: 502 });
  });
});

describe("getValues", () => {
  it("reads the whole tab as displayed text", async () => {
    const { fn, calls } = fakeFetch(200, { values: [["Week 1"], ["Comp Deadlift", "1x1@8", "225/245/245", 7]] });
    const values = await createSheetsApi(fn).getValues("t", ID, "Coach's Block (Jan)");

    const url = new URL(calls[0].url);
    expect(decodeURIComponent(url.pathname)).toBe(`/v4/spreadsheets/${ID}/values/'Coach''s Block (Jan)'`);
    expect(url.searchParams.get("valueRenderOption")).toBe("FORMATTED_VALUE");
    expect(values).toEqual([["Week 1"], ["Comp Deadlift", "1x1@8", "225/245/245", "7"]]);
  });

  it("an empty tab → no rows", async () => {
    const { fn } = fakeFetch(200, {});
    expect(await createSheetsApi(fn).getValues("t", ID, "Empty")).toEqual([]);
  });
});

describe("tabRange", () => {
  it.each([
    ["Block 4", "'Block 4'"],
    ["Coach's notes", "'Coach''s notes'"],
    ["A1:B2", "'A1:B2'"],
  ])("%s → %s", (title, range) => {
    expect(tabRange(title)).toBe(range);
  });
});

describe("default tab (the newest block)", () => {
  it("is the first (leftmost) visible tab in tab-bar order, not API order", () => {
    const tabs = [tab(5, "Og split", 2), tab(1, "Block 3", 0), tab(9, "Block 2", 1)];
    expect(defaultTab(tabs)?.title).toBe("Block 3");
  });

  it("skips hidden tabs", () => {
    const tabs = [tab(3, "Scratch", 0, true), tab(1, "Block 2", 1), tab(2, "Block 1", 2)];
    expect(defaultTab(tabs)?.title).toBe("Block 2");
    expect(visibleTabs(tabs).map((t) => t.title)).toEqual(["Block 2", "Block 1"]);
  });

  it("no visible tabs → null", () => {
    expect(defaultTab([tab(1, "Hidden", 0, true)])).toBeNull();
  });
});
