import { describe, expect, it } from "vitest";
import { columnsOf, desiredTexts, isPending, type LoggedSet, planRowWrite, type RowKnown, sameCell, type SheetNow } from "./rowSync.js";

const done = (weight: number | null, rpe: number | null = null): LoggedSet => ({ weight, rpe, completed: true });
const notDone = (weight: number | null = null): LoggedSet => ({ weight, rpe: null, completed: false });

// A row as imported: "Comp Bench | 3x5@8 | (empty) | (empty) | (empty)".
const imported = (over: Partial<RowKnown> = {}): RowKnown => ({
  nameText: "Comp Bench",
  prescribedText: "3x5@8",
  loadText: null,
  weight: { text: "", written: false },
  rpe: { text: "", written: false },
  notes: { text: "", written: false },
  ...over,
});
const sheet = (over: Partial<SheetNow> = {}): SheetNow => ({ name: "Comp Bench", prescribed: "3x5@8", load: null, weight: "", rpe: "", notes: "", ...over });

describe("desiredTexts: the row in the sheet's style", () => {
  it('an RPE range as logged: "7-8", not 8 (#63)', () => {
    const range = (weight: number): LoggedSet => ({ weight, rpe: 7, rpeMax: 8, completed: true });
    expect(desiredTexts([range(130), range(130)], null).rpe).toBe("7-8");
    expect(desiredTexts([range(130), done(130, 8)], null).rpe).toBe("7-8/8");
    expect(desiredTexts([{ weight: 100, rpe: 6, rpeMax: 6.5, completed: true }], null).rpe).toBe("6-6.5");
  });

  it("every set done at one weight → one number, like the coach writes it", () => {
    expect(desiredTexts([done(130, 8), done(130, 8), done(130, 8)], null)).toEqual({ weight: "130", rpe: "8", notes: "" });
  });

  it("different weights → one per set", () => {
    expect(desiredTexts([done(225, 7), done(245, 8), done(245, 8)], " bar speed good ")).toEqual({
      weight: "225/245/245",
      rpe: "7/8/8",
      notes: "bar speed good",
    });
  });

  it("only some sets done → only those, one per set (so it can't be read as every set)", () => {
    expect(desiredTexts([done(130), done(130), notDone()], null).weight).toBe("130/130");
  });

  it("an accessory's weight as text, exactly as typed (#84)", () => {
    const text = (weightText: string, completed = true): LoggedSet => ({ weight: null, weightText, rpe: 8, completed });
    expect(desiredTexts([text("1 100 plate and 2 hundreds"), text("1 100 plate and 2 hundreds")], null).weight).toBe(
      "1 100 plate and 2 hundreds",
    );
    expect(desiredTexts([text("stack 10"), text("stack 12")], null).weight).toBe("stack 10/stack 12");
    expect(desiredTexts([done(40), text("stack 12")], null).weight).toBe("40/stack 12");
    expect(desiredTexts([text("stack 12"), text("stack 12", false)], null).weight).toBe("stack 12"); // 1 of 2 done
  });

  it("text that's already in the sheet isn't written again (#84)", () => {
    expect(sameCell("weight", "stack 12", " stack 12 ", 3)).toBe(true);
    expect(sameCell("weight", "stack 12", "stack 10", 3)).toBe(false);
  });

  it("nothing done → empty cells", () => {
    expect(desiredTexts([notDone(130), notDone()], null)).toEqual({ weight: "", rpe: "", notes: "" });
  });

  it("half kilos and half RPEs as written; a bodyweight row has no weight", () => {
    expect(desiredTexts([done(142.5, 7.5), done(142.5, 7.5)], null)).toEqual({ weight: "142.5", rpe: "7.5", notes: "" });
    expect(desiredTexts([done(null), done(null)], null).weight).toBe("");
  });
});

describe("sameCell", () => {
  it('"130 all sets" and "130" say the same thing, read the way the import reads them', () => {
    expect(sameCell("weight", "130 all sets", "130", 3)).toBe(true);
    expect(sameCell("weight", "130kg", "130", 3)).toBe(true);
    expect(sameCell("weight", "225/245/245", "225/245/250", 3)).toBe(false);
    expect(sameCell("rpe", "6-6.5", "6 - 6.5", 2)).toBe(true);
  });

  it('an RPE range is not its higher end: "7-8" and "8" differ (#63)', () => {
    expect(sameCell("rpe", "7-8", "8", 2)).toBe(false);
    expect(sameCell("rpe", "8", "7-8", 2)).toBe(false);
    expect(sameCell("rpe", "7-8", "7–8", 2)).toBe(true);
    expect(sameCell("rpe", "8-8", "8", 2)).toBe(true);
  });

  it("notes compare as text; spaces at the ends don't count", () => {
    expect(sameCell("notes", " felt good ", "felt good", 1)).toBe(true);
    expect(sameCell("notes", "felt good", "Felt good", 1)).toBe(false);
  });

  it("empty is only the same as empty", () => {
    expect(sameCell("weight", "", "", 3)).toBe(true);
    expect(sameCell("weight", "", "130", 3)).toBe(false);
  });
});

describe("planRowWrite", () => {
  const want = desiredTexts([done(130, 8), done(130, 8), done(130, 8)], "felt fast");

  it("writes empty cells, and remembers it wrote them", () => {
    const plan = planRowWrite(imported(), want, sheet(), 3);
    expect(plan).toEqual({
      kind: "write",
      writes: [
        { column: "weight", text: "130" },
        { column: "rpe", text: "8" },
        { column: "notes", text: "felt fast" },
      ],
      skipped: [],
      known: { weight: { text: "130", written: true }, rpe: { text: "8", written: true }, notes: { text: "felt fast", written: true } },
    });
  });

  it("overwrites a cell that still holds what the app imported or wrote", () => {
    const known = imported({ weight: { text: "125", written: true }, rpe: { text: "7", written: false } });
    const plan = planRowWrite(known, want, sheet({ weight: "125", rpe: "7" }), 3);
    expect(plan.kind === "write" && plan.writes.map((w) => w.column)).toEqual(["weight", "rpe", "notes"]);
  });

  it("skips a cell someone changed in the sheet, and still writes the others", () => {
    const plan = planRowWrite(imported({ weight: { text: "125", written: true } }), want, sheet({ weight: "127.5 (coach)" }), 3);
    expect(plan).toMatchObject({ kind: "write", skipped: ["weight"], writes: [{ column: "rpe" }, { column: "notes" }] });
    if (plan.kind === "write") expect(plan.known.weight).toEqual({ text: "125", written: true }); // unchanged
  });

  it("writes nothing if the row moved (its Exercise or Prescribed cell changed)", () => {
    expect(planRowWrite(imported(), want, sheet({ name: "Machine Press" }), 3)).toEqual({ kind: "moved" });
    expect(planRowWrite(imported(), want, sheet({ prescribed: "3x8@9" }), 3)).toEqual({ kind: "moved" });
    expect(planRowWrite(imported(), want, sheet({ name: " Comp Bench " }), 3).kind).toBe("write"); // spaces don't count
  });

  it("doesn't rewrite a cell that already says the same thing another way", () => {
    const known = imported({ weight: { text: "130 all sets", written: false } });
    const plan = planRowWrite(known, want, sheet({ weight: "130 all sets", rpe: "8", notes: "felt fast" }), 3);
    expect(plan).toMatchObject({ kind: "write", writes: [], skipped: [] });
    if (plan.kind === "write") expect(plan.known.weight).toEqual({ text: "130 all sets", written: false });
  });

  it("Mark not done clears what the app wrote", () => {
    const known = imported({ weight: { text: "130", written: true }, rpe: { text: "8", written: true } });
    const plan = planRowWrite(known, desiredTexts([notDone(130), notDone(130)], null), sheet({ weight: "130", rpe: "8" }), 2);
    expect(plan).toMatchObject({ kind: "write", writes: [{ column: "weight", text: "" }, { column: "rpe", text: "" }] });
    if (plan.kind === "write") expect(plan.known.weight).toEqual({ text: "", written: false });
  });

  it("…but never clears text it didn't write (an unreadable cell from the import stays)", () => {
    const known = imported({ weight: { text: "3 plates 25 10 5", written: false } });
    const plan = planRowWrite(known, desiredTexts([done(null), done(null)], null), sheet({ weight: "3 plates 25 10 5" }), 2);
    expect(plan).toMatchObject({ kind: "write", writes: [], skipped: [] });
  });

  it("…and doesn't clear a cell the app wrote if someone changed it since", () => {
    const known = imported({ weight: { text: "130", written: true } });
    const plan = planRowWrite(known, desiredTexts([notDone()], null), sheet({ weight: "135" }), 1);
    expect(plan).toMatchObject({ kind: "write", writes: [], skipped: ["weight"] });
  });
});

describe("isPending: is the sheet behind the app?", () => {
  const synced = { weight: { text: "130", written: true }, rpe: { text: "8", written: true }, notes: { text: "", written: false } };

  it("no, when what the app last wrote is what it wants now", () => {
    expect(isPending(synced, { weight: "130", rpe: "8", notes: "" }, 3)).toBe(false);
  });

  it("yes, after a change that hasn't been written", () => {
    expect(isPending(synced, { weight: "132.5", rpe: "8", notes: "" }, 3)).toBe(true);
    expect(isPending(synced, { weight: "130", rpe: "8", notes: "new note" }, 3)).toBe(true);
  });

  it("no, for text from the import the app wouldn't clear anyway", () => {
    const fromImport = { weight: { text: "3 plates 25 10 5", written: false }, rpe: { text: "", written: false }, notes: { text: "", written: false } };
    expect(isPending(fromImport, { weight: "", rpe: "", notes: "" }, 2)).toBe(false);
  });

  it("no, when the sheet says the same thing another way", () => {
    const fromImport = { ...synced, weight: { text: "130 all sets", written: false } };
    expect(isPending(fromImport, { weight: "130", rpe: "8", notes: "" }, 3)).toBe(false);
  });
});

describe("a stacked tab (#64)", () => {
  it('separates sets with ", ", as its instructions ask', () => {
    expect(desiredTexts([done(110, 6), done(112.5, 7), done(112.5, 7)], null, ", ")).toMatchObject({ weight: "110, 112.5, 112.5", rpe: "6, 7, 7" });
    expect(desiredTexts([done(110, 6), done(110, 6)], null, ", ")).toMatchObject({ weight: "110", rpe: "6" });
  });

  it("checks the Weight in KG cell too: changed means the coach moved rows", () => {
    const known = imported({ prescribedText: "3x6", loadText: "110kg" });
    const want = desiredTexts([done(110, 6)], null, ", ");
    expect(planRowWrite(known, want, sheet({ prescribed: "3x6", load: "110kg" }), 1).kind).toBe("write");
    expect(planRowWrite(known, want, sheet({ prescribed: "3x6", load: "RPE 7" }), 1).kind).toBe("moved");
  });

  it("without a Notes column, notes aren't written or owed", () => {
    const want = desiredTexts([done(110, 6)], "felt quick", ", ");
    const plan = planRowWrite(imported(), want, sheet(), 1, columnsOf(false));
    expect(plan.kind === "write" && plan.writes.map((w) => w.column)).toEqual(["weight", "rpe"]);
    const after = imported({ weight: { text: "110", written: true }, rpe: { text: "6", written: true } });
    expect(isPending(after, want, 1, columnsOf(false))).toBe(false);
    expect(isPending(after, want, 1)).toBe(true);
  });
});
