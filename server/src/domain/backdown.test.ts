import { describe, expect, it } from "vitest";
import { backdownOf, type DayRow, guessTopRow, isRelative } from "./backdown.js";

// A day like the coach's: rows in sheet order, ids = positions.
const row = (position: number, name: string, category: string, prescription: string | null): DayRow => ({ id: position, position, name, category, prescription });
const DAY = [
  row(1, "Low Bar Squat", "squat", "1x6@8"),
  row(2, "Low Bar Squat", "squat", "2x6@-12%"),
  row(3, "Comp Bench", "bench", "1x1@8"),
  row(4, "Comp Bench", "bench", "3x4@-14%"),
  row(5, "Comp Bench (Paused)", "bench", "2x4@-12-14%"),
  row(6, "Close Grip Bench", "bench", "3x8@-20%"),
  row(7, "Lat Pulldown", "accessory", "3x10@-10%"),
];

describe("guessTopRow (#66)", () => {
  it("the nearest row above with the same exercise that isn't a % row", () => {
    expect(guessTopRow(DAY, DAY[1])).toBe(1);
    expect(guessTopRow(DAY, DAY[3])).toBe(3);
  });

  it("brackets ignored: 'Comp Bench (Paused)' goes with 'Comp Bench', skipping the % rows between", () => {
    expect(guessTopRow(DAY, DAY[4])).toBe(3);
  });

  it("otherwise the nearest non-% row of the same main lift", () => {
    expect(guessTopRow(DAY, DAY[5])).toBe(3);
  });

  it("the same exercise wins over a nearer row of the same lift", () => {
    const day = [row(1, "Comp Bench", "bench", "1x1@8"), row(2, "Close Grip Bench", "bench", "1x6@8"), row(3, "Comp Bench", "bench", "3x4@-14%")];
    expect(guessTopRow(day, day[2])).toBe(1);
  });

  it("the nearest one when there are several", () => {
    const day = [row(1, "Low Bar Squat", "squat", "1x6@8"), row(2, "Low Bar Squat", "squat", "1x3@9"), row(3, "Low Bar Squat", "squat", "2x6@-12%")];
    expect(guessTopRow(day, day[2])).toBe(2);
  });

  it("otherwise none: accessories don't borrow another exercise's top set", () => {
    expect(guessTopRow(DAY, DAY[6])).toBeNull();
    const accessories = [row(1, "Cable Row", "accessory", "3x10@8"), row(2, "Lat Pulldown", "accessory", "3x10@-10%")];
    expect(guessTopRow(accessories, accessories[1])).toBeNull();
    expect(guessTopRow([row(1, "Low Bar Squat", "squat", "2x6@-12%")], row(1, "Low Bar Squat", "squat", "2x6@-12%"))).toBeNull();
  });

  it("skips a row set off another set: '+10-15kg of top' isn't the top set", () => {
    const day = [row(1, "Low Bar Squat", "squat", "1x7@6"), row(2, "Low Bar Squat", "squat", "1x1@+10-15kg of top"), row(3, "Low Bar Squat", "squat", "2x7@-10% of rep set")];
    expect(guessTopRow(day, day[2])).toBe(1);
  });

  it("only rows above it count", () => {
    const later = [row(1, "Comp Deadlift", "deadlift", "2x4@-14%"), row(2, "Comp Deadlift", "deadlift", "1x1@8")];
    expect(guessTopRow(later, later[0])).toBeNull();
  });
});

describe("isRelative (#66)", () => {
  it("rows set off another set", () => {
    for (const p of ["2x4@-14%", "2x6@12% less", "1x1@+10-15kg of top", "1x1@+5kg", "3x5@-10kg", "1x3@95% of rep set", "1x1@−10%"]) {
      expect(isRelative(p), p).toBe(true);
    }
  });
  it("not top sets, or rows with no intensity", () => {
    for (const p of ["1x7@6", "3x5@7-8", "1x3@120kg", "3x10", "1x1@go up", null, "not a prescription"]) {
      expect(isRelative(p), String(p)).toBe(false);
    }
  });
});

describe("backdownOf (#66)", () => {
  const withTop = (r: DayRow, topRowId: number | null, topSetNo: number | null = null) => ({ ...r, topRowId, topSetNo });

  it("null for a row that isn't a % backdown", () => {
    expect(backdownOf(DAY, withTop(DAY[0], null))).toBeNull();
  });

  it("the guess, until one is chosen", () => {
    expect(backdownOf(DAY, withTop(DAY[4], null))).toEqual({ pctLow: 12, pctHigh: 14, topRowId: 3, topSetNo: null, guessed: true });
  });

  it("the athlete's choice, set included", () => {
    expect(backdownOf(DAY, withTop(DAY[5], 4, 2))).toEqual({ pctLow: 20, pctHigh: 20, topRowId: 4, topSetNo: 2, guessed: false });
  });

  it("a choice that no longer fits (not an earlier row of the day) falls back to the guess", () => {
    expect(backdownOf(DAY, withTop(DAY[1], 99, 1))).toMatchObject({ topRowId: 1, topSetNo: null, guessed: true });
    expect(backdownOf(DAY, withTop(DAY[4], 1, 1))).toMatchObject({ topRowId: 1, topSetNo: 1, guessed: false }); // earlier: fine
    expect(backdownOf(DAY, withTop(DAY[3], 5, 1))).toMatchObject({ topRowId: 3, guessed: true }); // later: not
  });
});
