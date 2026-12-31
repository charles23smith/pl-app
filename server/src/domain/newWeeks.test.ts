import { describe, expect, it } from "vitest";
import { findNewWeeks, type StoredWeek, weeksName } from "./newWeeks.js";
import { parseProgram } from "./parseProgram.js";

// Made-up tabs: the names and numbers aren't from a real program.

// Side by side: a 5-column block per week, a blank column between.
const week = (label: string, rows: string[][]) => [[label, "Prescribed", "Weight", "RPE", "Notes"], ...rows];
const sideBySide = (...weeks: string[][][]) => {
  const height = Math.max(...weeks.map((w) => w.length));
  return Array.from({ length: height }, (_, r) => weeks.flatMap((w) => [...(w[r] ?? []), ...Array(5 - (w[r] ?? []).length).fill(""), ""]));
};
const usual = (label: string) => week(label, [["Monday"], ["Comp Squat", "1x3@8"], ["Leg Press", "3x10@8"], ["Wednesday"], ["Comp Bench", "3x5@8"]]);

// What the app stores at import: each week's heading and its exercise-name cells. withHeadings false: a
// block imported before #108.
const storedFrom = (tab: string[][], weeks: number, withHeadings = true): StoredWeek[] =>
  parseProgram(tab).weeks.slice(0, weeks).map((w) => ({
    week: w.week,
    heading: withHeadings ? { label: w.label, cell: w.cell } : null,
    nameCells: w.days.flatMap((d) => d.exercises.map((e) => e.sheetRow.name.cell)),
  }));

describe("findNewWeeks (#108): side by side", () => {
  const imported = sideBySide(usual("Week 1"), usual("Week 2"));
  const stored = storedFrom(imported, 2);

  it("the same weeks as in the app: nothing new", () => {
    expect(findNewWeeks(stored, parseProgram(imported))).toEqual({ status: "none" });
  });

  it("a week added to the right: it's new, numbered after the block's", () => {
    const found = findNewWeeks(stored, parseProgram(sideBySide(usual("Week 1"), usual("Week 2"), usual("Week 3"))));
    expect(found.status).toBe("new");
    if (found.status !== "new") return;
    expect(found.weeks.map((w) => [w.week, w.label, w.cell])).toEqual([[3, "Week 3", "M1"]]);
    expect(found.weeks[0].days.map((d) => d.exercises.map((e) => e.name))).toEqual([["Comp Squat", "Leg Press"], ["Comp Bench"]]);
    expect(found.problems).toEqual([]);
  });

  it("two weeks added; only their unreadable rows are listed", () => {
    const oldBad = week("Week 2", [["Monday"], ["Comp Squat", "1x3@8"], ["Leg Press", "3x10@8"], ["Wednesday"], ["Comp Bench", "3x5@8"], ["Dips", "lots"]]);
    const newBad = week("Week 4", [["Monday"], ["Comp Squat", "1x2@8"], ["Hack Squat", "some"], ["Wednesday"], ["Comp Bench", "3x5@8"]]);
    const tab = sideBySide(usual("Week 1"), oldBad, usual("Week 3"), newBad);
    const found = findNewWeeks(storedFrom(tab, 2), parseProgram(tab));
    expect(found.status).toBe("new");
    if (found.status !== "new") return;
    expect(found.weeks.map((w) => w.week)).toEqual([3, 4]);
    expect(found.problems.map((p) => p.where)).toEqual(["Week 4 › Monday"]);
    expect(weeksName(found.weeks)).toBe("Weeks 3–4");
  });

  it("a prescription edited in a week already in the app doesn't stop the new week (and isn't brought in)", () => {
    const edited = week("Week 2", [["Monday"], ["Comp Squat", "1x2@9"], ["Leg Press", "3x12@8"], ["Wednesday"], ["Comp Bench", "4x5@8"]]);
    expect(findNewWeeks(stored, parseProgram(sideBySide(usual("Week 1"), edited, usual("Week 3")))).status).toBe("new");
  });

  it("a week removed: changed", () => {
    expect(findNewWeeks(stored, parseProgram(sideBySide(usual("Week 2"))))).toEqual({ status: "changed" });
  });

  it("a week put in front (the old weeks move right): changed, nothing added", () => {
    expect(findNewWeeks(stored, parseProgram(sideBySide(usual("Week 0"), usual("Week 1"), usual("Week 2"))))).toEqual({ status: "changed" });
  });

  it("a row inserted in an old week (its rows move down): changed", () => {
    const inserted = week("Week 2", [["Monday"], ["Comp Squat", "1x3@8"], ["Belt Squat", "3x8@8"], ["Leg Press", "3x10@8"], ["Wednesday"], ["Comp Bench", "3x5@8"]]);
    expect(findNewWeeks(stored, parseProgram(sideBySide(usual("Week 1"), inserted, usual("Week 3"))))).toEqual({ status: "changed" });
  });

  it("a week renamed in place (same cell, new heading): changed", () => {
    expect(findNewWeeks(stored, parseProgram(sideBySide(usual("Week 1"), usual("Deload"), usual("Week 3"))))).toEqual({ status: "changed" });
  });

  it("a block imported before #108 (no headings): rows still compared, new weeks still found", () => {
    const old = storedFrom(imported, 2, false);
    expect(findNewWeeks(old, parseProgram(sideBySide(usual("Week 1"), usual("Week 2"), usual("Week 3")))).status).toBe("new");
    expect(findNewWeeks(old, parseProgram(sideBySide(usual("Week 2"))))).toEqual({ status: "changed" });
  });

  it("a block with no sheet rows can't be checked: changed", () => {
    expect(findNewWeeks([{ week: 1, heading: null, nameCells: [] }], parseProgram(imported))).toEqual({ status: "changed" });
    expect(findNewWeeks([], parseProgram(imported))).toEqual({ status: "changed" });
  });
});

describe("findNewWeeks (#108): stacked", () => {
  const header = ["", "Weight in KG", "Exercise", "Sets x Reps", "Actual Numbers", "Actual RPE"];
  const stackedWeek = (label: string) => [[label], header, ["D1 Monday", "RPE 7", "Comp Squat", "1x3"], ["", "", "Leg Press", "3x10"], ["D2 Wednesday", "RPE 8", "Comp Bench", "3x5"]];
  const imported = [...stackedWeek("Week 1"), ...stackedWeek("Week 2")];
  const stored = storedFrom(imported, 2);

  it("a week added below: it's new", () => {
    const tab = [...imported, ...stackedWeek("Week 3")];
    expect(parseProgram(tab).layout).toBe("stacked");
    const found = findNewWeeks(stored, parseProgram(tab));
    expect(found.status === "new" && found.weeks.map((w) => [w.week, w.label])).toEqual([[3, "Week 3"]]);
  });

  it("nothing below: nothing new", () => {
    expect(findNewWeeks(stored, parseProgram(imported))).toEqual({ status: "none" });
  });

  it("a week inserted above (the old weeks move down): changed", () => {
    expect(findNewWeeks(stored, parseProgram([...stackedWeek("Week 0"), ...imported]))).toEqual({ status: "changed" });
  });
});

describe("weeksName", () => {
  it("one week, or a range", () => {
    expect(weeksName([{ week: 5 }])).toBe("Week 5");
    expect(weeksName([{ week: 5 }, { week: 6 }])).toBe("Weeks 5–6");
  });
});
