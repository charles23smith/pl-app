import { describe, expect, it } from "vitest";
import { type LastWeekRow, lastWeekSets } from "./lastWeek.js";

const SQUAT = 1, BENCH = 2, ROW = 3;
const logged = (setNo: number, weight: number | null, extra: Partial<LastWeekRow["sets"][number]> = {}) => ({ setNo, weight, weightText: null, reps: 5, rpe: 8, rpeMax: null, done: true, ...extra });
const skipped = (setNo: number) => ({ ...logged(setNo, null), reps: null, rpe: null, done: false });
// A row of `sets` sets of `reps` target reps ("3x5" → today(…, 3, "5"))
const today = (dayExerciseId: number, exerciseId: number, position: number, sets = 3, reps = "5") => ({
  dayExerciseId, exerciseId, position, setNos: Array.from({ length: sets }, (_, i) => i + 1), scheme: Array<string>(sets).fill(reps),
});
const last = (dayExerciseId: number, exerciseId: number, position: number, sets: LastWeekRow["sets"], reps = "5"): LastWeekRow => ({
  dayExerciseId, exerciseId, position, sets, scheme: Array<string>(sets.length).fill(reps),
});
const set = (weight: number | null, extra = {}) => ({ weight, weightText: null, reps: 5, rpe: 8, rpeMax: null, ...extra });

describe("lastWeekSets (#109)", () => {
  it("each set as logged, by set number", () => {
    const got = lastWeekSets([today(21, SQUAT, 1)], [last(11, SQUAT, 1, [logged(1, 225, { rpe: 7 }), logged(2, 245), logged(3, 245, { reps: 4, rpe: 8, rpeMax: 9 })])]);
    expect(got.get(21)).toEqual([set(225, { rpe: 7 }), set(245), set(245, { reps: 4, rpeMax: 9 })]);
  });

  it("a top set and its back-off sets each get their own row, in order", () => {
    const got = lastWeekSets(
      [today(21, SQUAT, 1, 1), today(22, BENCH, 2, 1), today(23, SQUAT, 3, 2)],
      [last(11, SQUAT, 1, [logged(1, 200)]), last(12, BENCH, 2, [logged(1, 100)]), last(13, SQUAT, 4, [logged(1, 175), logged(2, 175)])],
    );
    expect(got.get(21)).toEqual([set(200)]);
    expect(got.get(23)).toEqual([set(175), set(175)]);
  });

  it("moved within the day: matched by exercise, not position", () => {
    const got = lastWeekSets([today(21, BENCH, 1, 1), today(22, SQUAT, 2, 1)], [last(11, SQUAT, 1, [logged(1, 200)]), last(12, BENCH, 2, [logged(1, 100)])]);
    expect(got.get(22)).toEqual([set(200)]);
    expect(got.get(21)).toEqual([set(100)]);
  });

  it("only the same sets and reps: 1x7 now, 1x5 last week → nothing", () => {
    const got = lastWeekSets([today(21, SQUAT, 1, 1, "7")], [last(11, SQUAT, 1, [logged(1, 200)], "5")]);
    expect(got.has(21)).toBe(false);
  });

  it("…1x7 ↔ 1x7 even when the RPE changed (only the logged RPE is kept, the target isn't compared)", () => {
    const got = lastWeekSets([today(21, SQUAT, 1, 1, "7")], [last(11, SQUAT, 1, [logged(1, 190, { reps: 7, rpe: 7 })], "7")]);
    expect(got.get(21)).toEqual([set(190, { reps: 7, rpe: 7 })]);
  });

  it("…a top set that changed skips to nothing, while its back-off row (same scheme) still matches", () => {
    const got = lastWeekSets(
      [today(21, SQUAT, 1, 1, "7"), today(22, SQUAT, 2, 3, "5")],
      [last(11, SQUAT, 1, [logged(1, 200)], "3"), last(12, SQUAT, 2, [logged(1, 170), logged(2, 170), logged(3, 170)], "5")],
    );
    expect(got.has(21)).toBe(false);
    expect(got.get(22)).toEqual([set(170), set(170), set(170)]);
  });

  it("…a different number of sets is a different scheme (3x5 vs 4x5)", () => {
    const got = lastWeekSets([today(21, SQUAT, 1, 4, "5")], [last(11, SQUAT, 1, [logged(1, 170), logged(2, 170), logged(3, 170)], "5")]);
    expect(got.has(21)).toBe(false);
  });

  it("a rep range is part of the scheme as written (8-10 ↔ 8-10, not 8)", () => {
    const got = lastWeekSets([today(21, ROW, 1, 1, "8-10"), today(22, ROW, 2, 1, "8")], [last(11, ROW, 1, [logged(1, 60)], "8-10")]);
    expect(got.get(21)).toEqual([set(60)]);
    expect(got.has(22)).toBe(false);
  });

  it("a text weight is kept; a skipped set is null", () => {
    const got = lastWeekSets([today(21, ROW, 1, 3, "10")], [last(11, ROW, 1, [logged(1, null, { weightText: "stack 12", reps: 10, rpe: null }), skipped(2), skipped(3)], "10")]);
    expect(got.get(21)).toEqual([set(null, { weightText: "stack 12", reps: 10, rpe: null }), null, null]);
  });

  it("nothing done last week, no such exercise, or no such row: not in the map", () => {
    const got = lastWeekSets([today(21, SQUAT, 1), today(22, ROW, 2), today(23, SQUAT, 3)], [last(11, SQUAT, 1, [skipped(1), skipped(2), skipped(3)])]);
    expect([...got.keys()]).toEqual([]);
  });
});
