import { describe, expect, it } from "vitest";
import { parseProgram } from "./parseProgram.js";

// A hand-made tab in the second coach's layout (#64): one column of days, weeks stacked top to bottom.
// Made up for the tests: the names, weights and wording aren't from a real program.
//
//    A              B               C                            D            E                  F
//  1 Put your numbers in with commas: 100, 102.5, 105
//  2 Week 1
//  3                Weight in KG    Exercise                     Sets x Reps  Actual Numbers     Actual RPE
//  4 D1 Monday      RPE 6           Comp Squat                   1x4          140                6
//  5                110kg           Comp Squat                   3x4          130, 130, 132.5    7, 7, 7.5
//  6                                BRACE BEFORE EVERY REP
//  7                RPE 8           Leg Press: slow on the way down  3x10
//  8
//  9 D2 tueaday     RPE 7           Comp Bench                   4x3
// 10                                Cable Row                    3x12
// 11 D3 Thursday                    Rest
// 12 D1 Monday      RPE 7           Comp Squat                   1x3                                     ← week 2: D1 again
// 13                                Hack Squat                   three sets
// 14                                Dips                         2xAMRAP
// 15 D2 Tuesday     RPE 7-8         Comp Bench                   5x3
// 16 Wk 3
// 17                Weight in KG    Exercise                     Sets x Reps  Actual Numbers     Actual RPE
// 18 D1 Monday      115             Comp Squat                   2x2
const tab: string[][] = [
  ["Put your numbers in with commas: 100, 102.5, 105"],
  ["Week 1"],
  ["", "Weight in KG", "Exercise", "Sets x Reps", "Actual Numbers", "Actual RPE"],
  ["D1 Monday", "RPE 6", "Comp Squat", "1x4", "140", "6"],
  ["", "110kg", "Comp Squat", "3x4", "130, 130, 132.5", "7, 7, 7.5"],
  ["", "", "BRACE BEFORE EVERY REP"],
  ["", "RPE 8", "Leg Press: slow on the way down", "3x10"],
  [],
  ["D2 tueaday", "RPE 7", "Comp Bench", "4x3"],
  ["", "", "Cable Row", "3x12"],
  ["D3 Thursday", "", "Rest"],
  ["D1 Monday", "RPE 7", "Comp Squat", "1x3"],
  ["", "", "Hack Squat", "three sets"],
  ["", "", "Dips", "2xAMRAP"],
  ["D2 Tuesday", "RPE 7-8", "Comp Bench", "5x3"],
  ["Wk 3"],
  ["", "Weight in KG", "Exercise", "Sets x Reps", "Actual Numbers", "Actual RPE"],
  ["D1 Monday", "115", "Comp Squat", "2x2"],
];

describe("parseProgram: a stacked tab (#64)", () => {
  const parsed = parseProgram(tab);
  const [week1, week2, week3] = parsed.weeks;

  it("is read as stacked, one week per label or each time the day numbers start over", () => {
    expect(parsed.layout).toBe("stacked");
    expect(parsed.weeks.map((w) => [w.label, w.cell])).toEqual([
      ["Week 1", "A2"], // the label above the header row
      ["Week 2", "A12"], // no label: D1 after D3
      ["Wk 3", "A16"],
    ]);
  });

  it("names days by weekday, misspelled or not, and keeps rest days in their place", () => {
    expect(week1.days.map((d) => d.name)).toEqual(["Monday", "Tuesday"]);
    expect(week1.restDays.find((d) => d.name === "Thursday")).toMatchObject({ listed: true });
  });

  it("reads the target, the sets and what was logged", () => {
    const [top, work] = week1.days[0].exercises;
    expect(top.sets).toEqual([
      expect.objectContaining({ prescription: "1x4 @ RPE 6", repsMin: 4, repsMax: 4, rpeMin: 6, targetWeight: null, weight: 140, rpe: 6, done: true }),
    ]);
    expect(work.sets.map((s) => [s.prescription, s.targetWeight, s.weight, s.rpe])).toEqual([
      ["3x4 @ 110kg", 110, 130, 7],
      ["3x4 @ 110kg", 110, 130, 7],
      ["3x4 @ 110kg", 110, 132.5, 7.5],
    ]);
    expect(work.sheetRow).toEqual({
      name: { cell: "C5", text: "Comp Squat" },
      prescribed: { cell: "D5", text: "3x4" },
      load: { cell: "B5", text: "110kg" },
      weight: { cell: "E5", text: "130, 130, 132.5" },
      rpe: { cell: "F5", text: "7, 7, 7.5" },
      notes: null, // no Notes column: notes stay in the app
    });
  });

  it("keeps names as written, and a line of text only is a cue for the day", () => {
    const monday = week1.days[0];
    expect(monday.exercises.map((e) => e.name)).toEqual(["Comp Squat", "Comp Squat", "Leg Press: slow on the way down"]);
    expect(monday.note).toBe("BRACE BEFORE EVERY REP");
    expect(monday.exercises[2].sets).toHaveLength(3);
  });

  it("reads AMRAP sets and RPE ranges, and reports sets it can't read", () => {
    const [squat, dips] = week2.days[0].exercises;
    expect(squat.name).toBe("Comp Squat");
    expect(dips.sets.map((s) => [s.repsMin, s.repsMax])).toEqual([[null, null], [null, null]]);
    expect(week2.days[1].exercises[0].sets[0]).toMatchObject({ rpeMin: 7, rpeMax: 8 });
    expect(parsed.problems).toEqual([expect.objectContaining({ cell: "D13", message: expect.stringContaining('"three sets" isn\'t sets×reps') })]);
  });

  it("skips the header when it's repeated, and reads a bare number as kg", () => {
    expect(week3.days[0].exercises[0].sets[0]).toMatchObject({ prescription: "2x2 @ 115", targetWeight: 115 });
  });
});

describe("parseProgram: stacked tabs with less in them", () => {
  const header = ["", "Weight in KG", "Exercise", "Sets x Reps", "Actual Numbers", "Actual RPE", "Notes"];

  it("with no week labels and no repeated day numbers, the whole tab is Week 1", () => {
    const parsed = parseProgram([header, ["Day 1", "RPE 6", "Comp Bench", "3x5"], ["Day 2", "RPE 6", "Comp Squat", "3x5"]]);
    expect(parsed.weeks.map((w) => w.label)).toEqual(["Week 1"]);
    expect(parsed.weeks[0].days.map((d) => d.name)).toEqual(["Day 1", "Day 2"]); // no weekday: as written
  });

  it("reads a Notes column when there is one", () => {
    const parsed = parseProgram([header, ["D1 Monday", "RPE 6", "Comp Bench", "2x5", "", "", "elbows in"]]);
    const bench = parsed.weeks[0].days[0].exercises[0];
    expect(bench.comments).toEqual(["elbows in"]);
    expect(bench.sheetRow.notes).toEqual({ cell: "G2", text: "elbows in" });
  });

  it("text weights split on commas", () => {
    const parsed = parseProgram([header, ["D1 Monday", "", "Lat Pulldown", "2x10", "stack 10, stack 12", "8, 9"]]);
    expect(parsed.weeks[0].days[0].exercises[0].sets.map((s) => s.weightText)).toEqual(["stack 10", "stack 12"]);
  });

  it("explains when no day heading is found", () => {
    const parsed = parseProgram([header]);
    expect(parsed.weeks).toEqual([]);
    expect(parsed.problems[0].message).toContain('"D1 Monday"');
  });
});
