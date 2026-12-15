import { describe, expect, it } from "vitest";
import { a1, type ImportedWeek, parseProgram } from "./parseProgram.js";

// A hand-made tab in the coach's layout (#44): weeks side by side, scratch notes between them, a
// block marked "Ignore this week", a rest day, a day heading with a note, and messy logged cells.

type Log = [weight?: string, rpe?: string, notes?: string];

function block(grid: string[][], col: number, label: string, logs: Record<number, Log> = {}, ignore = false) {
  const put = (row: number, c: number, value: string) => {
    while (grid.length <= row) grid.push([]);
    grid[row][c] = value;
  };
  if (ignore) put(0, col, "Ignore this week");
  const rows: (string[] | null)[] = [
    [label, "Prescribed", "Weight", "RPE", "Notes"], // row 2
    ["Wednesday (1st DL/3rd BP)"], // 3
    ["Comp Deadlift (Ascending)", "1x1@10kg more than top"], // 4
    ["Comp Deadlift", "1x4@5"], // 5
    ["Comp Deadlift", "2x4@-14%"], // 6
    ["Belt Squat (Make it squatty)", "3x8@7-8"], // 7
    ["TBar Row", "3x10@9"], // 8
    null, // 9
    ["Thursday"], // 10
    ["Comp Bench", "2x1@6"], // 11
    ["Machine Press", "3x8@9"], // 12
    ["Preacher Curl Machine", "3x10@9"], // 13
    null, // 14
    ["Sunday"], // 15
    ["Rest"], // 16
    null, // 17
    ["Saturday (2nd DL/4th BP)", "*lmk if you'd rather do ascending DL on this day"], // 18
    ["Wedge Deadlifts", "1x6@5"], // 19
    ["Stiff Leg Deadlift", "2x5@6"], // 20
  ];
  rows.forEach((cells, i) => {
    const row = i + 1;
    cells?.forEach((value, c) => put(row, col + c, value));
    const log = logs[row + 1]; // keyed by the sheet's row number
    if (log) log.forEach((value, c) => value !== undefined && put(row, col + 2 + c, value));
  });
}

function realisticTab(): string[][] {
  const grid: string[][] = [];
  // Week 1 (A–E): fully done; Preacher Curl left blank (skipped).
  block(grid, 0, "Week 1", {
    4: ["240", "6"], 5: ["195", "5"], 6: ["205/205"], 7: ["150/150/150"], 8: ["3 plates 25 10 5"],
    11: ["125/110", "6-6.5", "wrist wraps helped"], 12: ["225/245/245"],
    19: ["205", "6"], 20: ["170 all sets"],
  });
  // Scratch notes between blocks (G): not part of any week.
  grid[2][6] = "Game look at acc";
  grid[3][6] = "4 week block";
  grid[5][6] = "week 4 secondary comes before week 4 primary";
  // An abandoned first attempt at week 1 (I–M): skipped, even though it has logs.
  block(grid, 8, "Week 1", { 4: ["230", "7"] }, true);
  // Week 2 (O–S): Wednesday done; Thursday started (only Comp Bench logged).
  block(grid, 14, "Week 2", { 4: ["245"], 5: ["200"], 6: ["210", "N/A"], 7: ["155"], 8: ["120"], 11: ["127.5", "6"] });
  // Week 3 (U–Y): nothing logged yet.
  block(grid, 20, "Week 3");
  return grid;
}

const parsed = parseProgram(realisticTab());
const week = (n: number) => parsed.weeks.find((w) => w.week === n) as ImportedWeek;
const exercise = (w: number, d: number, name: string) =>
  week(w).days.find((x) => x.day === d)!.exercises.find((e) => e.name === name)!;
// Every row of that exercise on the day (a top set and its back-off rows), and all their sets in order.
const rowsOf = (w: number, d: number, name: string) =>
  week(w).days.find((x) => x.day === d)!.exercises.filter((e) => e.name === name);
const setsOf = (w: number, d: number, name: string) => rowsOf(w, d, name).flatMap((e) => e.sets);

describe("weeks", () => {
  it("are read left to right, skipping the ignored block, and numbered by position", () => {
    expect(parsed.weeks.map((w) => [w.week, w.label, w.cell])).toEqual([
      [1, "Week 1", "A2"],
      [2, "Week 2", "O2"],
      [3, "Week 3", "U2"],
    ]);
    expect(parsed.skipped).toEqual([{ label: "Week 1", cell: "I2" }]);
  });

  it("scratch notes between blocks are ignored, even one that starts with \"week 4\"", () => {
    const names = parsed.weeks.flatMap((w) => w.days.flatMap((d) => d.exercises.map((e) => e.name)));
    expect(names).not.toContain("Game look at acc");
    expect(parsed.weeks).toHaveLength(3);
  });

  it("'Ignore this week' in the heading itself also skips the block", () => {
    const grid: string[][] = [];
    block(grid, 0, "Week 1");
    grid[1][0] = "Week 1 (ignore)";
    block(grid, 6, "Week 1");
    const result = parseProgram(grid);
    expect(result.skipped.map((s) => s.cell)).toEqual(["A2"]);
    expect(result.weeks.map((w) => w.cell)).toEqual(["G2"]);
  });
});

describe("blocks that aren't called \"Week N\"", () => {
  // The real sheet starts with a "Deload" block: Sunday rest, one training day, Tuesday rest.
  function withDeload(): string[][] {
    const grid: string[][] = [
      ["lmk if you want the week to start on wednesday"],
      ["Deload", "Prescribed", "Weight", "RPE", "Notes"],
      ["Sunday"],
      ["Rest"],
      [],
      ["Monday(1st SQ/1stBP)", "*if you want the week to start on wednesday, run this day on monday"],
      ["Low Bar Squat", "1x6@5"],
      ["Comp Bench", "3x6@-10%"],
      [],
      ["Tuesday"],
      ["Rest"],
    ];
    block(grid, 5, "Week 1"); // right next to it: no scratch column in between
    return grid;
  }

  it("a heading with \"Prescribed\" next to it starts a block, even with one training day", () => {
    const result = parseProgram(withDeload());
    expect(result.weeks.map((w) => [w.week, w.label, w.cell, w.days.length])).toEqual([
      [1, "Deload", "A2", 1],
      [2, "Week 1", "F2", 3],
    ]);
    expect(result.weeks[0].days[0]).toMatchObject({
      day: 1,
      name: "Monday(1st SQ/1stBP)",
      note: "*if you want the week to start on wednesday, run this day on monday",
    });
    expect(result.problems).toEqual([]);
  });

  it("rest days before and after the only training day keep their places (#65)", () => {
    const deload = parseProgram(withDeload()).weeks[0];
    expect(deload.restDays.map((r) => [r.position, r.name])).toEqual([
      [1, "Sunday"],
      [3, "Tuesday"],
    ]);
    expect(deload.days.map((d) => [d.day, d.position])).toEqual([[1, 2]]);
  });

  it("the previous block's Notes header next to the following block isn't mistaken for a heading", () => {
    expect(parseProgram(withDeload()).weeks.map((w) => w.label)).not.toContain("Notes");
  });
});

describe("days", () => {
  it("are the training days in sheet order, numbered without the rest day", () => {
    expect(week(1).days.map((d) => [d.day, d.name])).toEqual([
      [1, "Wednesday (1st DL/3rd BP)"],
      [2, "Thursday"],
      [3, "Saturday (2nd DL/4th BP)"],
    ]);
  });

  it("keep the rest day in its place in the week, unnumbered (#65)", () => {
    expect(week(1).days.map((d) => [d.position, d.name])).toEqual([
      [1, "Wednesday (1st DL/3rd BP)"],
      [2, "Thursday"],
      [4, "Saturday (2nd DL/4th BP)"],
    ]);
    expect(week(1).restDays).toEqual([{ position: 3, name: "Sunday", note: null }]);
  });

  it("keep the coach's note from the heading row", () => {
    expect(week(1).days[2].note).toBe("*lmk if you'd rather do ascending DL on this day");
    expect(week(1).days[0].note).toBeNull();
  });

  it("a rest day's note: the heading's, then anything written on the Rest row (#65)", () => {
    const grid = [
      ["Week 1", "Prescribed", "Weight", "RPE", "Notes"],
      ["Monday"],
      ["Squat", "3x5@7"],
      ["Tuesday", "*recovery day"],
      ["Rest (walk 30 min)", "", "", "", "stretch hips"],
      ["Wednesday"],
      ["Rest."],
    ];
    expect(parseProgram(grid).weeks[0].restDays).toEqual([
      { position: 2, name: "Tuesday", note: "*recovery day · Rest (walk 30 min) · stretch hips" },
      { position: 3, name: "Wednesday", note: null },
    ]);
  });

  it("a week with nothing but rest days isn't a week (#65)", () => {
    const grid = [
      ["Week 1", "Prescribed", "Weight", "RPE", "Notes", "", "Week 2", "Prescribed", "Weight", "RPE", "Notes"],
      ["Sunday", "", "", "", "", "", "Monday"],
      ["Rest", "", "", "", "", "", "Squat", "3x5@7"],
    ];
    const result = parseProgram(grid);
    expect(result.weeks.map((w) => [w.week, w.label, w.restDays.length])).toEqual([[1, "Week 2", 0]]);
  });
});

describe("exercises and sets", () => {
  it("each sheet row is its own exercise, so a top set and its back-off rows stay apart (#55)", () => {
    expect(rowsOf(3, 1, "Comp Deadlift").map((e) => e.sets.map((s) => [s.setNo, s.prescription]))).toEqual([
      [[1, "1x1@10kg more than top"]],
      [[1, "1x4@5"]],
      [
        [1, "2x4@-14%"],
        [2, "2x4@-14%"],
      ],
    ]);
    expect(week(3).days[0].exercises.map((e) => e.name)).toEqual([
      "Comp Deadlift",
      "Comp Deadlift",
      "Comp Deadlift",
      "Belt Squat",
      "TBar Row",
    ]);
  });

  it("a bracketed note stays on its own row", () => {
    expect(rowsOf(3, 1, "Comp Deadlift").map((e) => e.note)).toEqual(["Ascending", null, null]);
  });

  it("text in brackets becomes the exercise's note", () => {
    expect(exercise(3, 1, "Comp Deadlift").note).toBe("Ascending");
    expect(exercise(3, 1, "Belt Squat").note).toBe("Make it squatty");
  });

  it("each set gets the reps and RPE ranges of its row", () => {
    expect(exercise(3, 1, "Belt Squat").sets[0]).toMatchObject({ repsMin: 8, repsMax: 8, rpeMin: 7, rpeMax: 8 });
    expect(exercise(3, 1, "Comp Deadlift").sets[0]).toMatchObject({ repsMin: 1, rpeMin: null, rpeMax: null });
  });

  it("each set remembers its row's Weight cell (for writing results back later)", () => {
    expect(rowsOf(2, 1, "Comp Deadlift").map((e) => e.sets.map((s) => s.cell))).toEqual([["Q4"], ["Q5"], ["Q6", "Q6"]]);
    expect(exercise(1, 3, "Stiff Leg Deadlift").sets[0].cell).toBe("C20");
  });

  it("each row keeps its five cells and what they held, for writing results back (#56)", () => {
    expect(exercise(1, 2, "Comp Bench").sheetRow).toEqual({
      name: { cell: "A11", text: "Comp Bench" },
      prescribed: { cell: "B11", text: "2x1@6" },
      weight: { cell: "C11", text: "125/110" },
      rpe: { cell: "D11", text: "6-6.5" },
      notes: { cell: "E11", text: "wrist wraps helped" },
    });
    // The name cell is kept as written, brackets included: that's what's checked before writing.
    expect(rowsOf(2, 1, "Comp Deadlift")[0].sheetRow.name).toEqual({ cell: "O4", text: "Comp Deadlift (Ascending)" });
    expect(rowsOf(3, 1, "Comp Deadlift")[2].sheetRow.weight).toEqual({ cell: "W6", text: "" });
  });
});

describe("logged results", () => {
  it("weights and RPEs are read per set", () => {
    expect(setsOf(1, 1, "Comp Deadlift").map((s) => [s.weight, s.rpe])).toEqual([
      [240, 6],
      [195, 5],
      [205, null],
      [205, null],
    ]);
    expect(exercise(1, 2, "Machine Press").sets.map((s) => s.weight)).toEqual([225, 245, 245]);
    expect(setsOf(1, 2, "Comp Bench").map((s) => [s.weight, s.rpe])).toEqual([
      [125, 6.5],
      [110, 6.5],
    ]);
    expect(exercise(1, 3, "Stiff Leg Deadlift").sets.map((s) => s.weight)).toEqual([170, 170]);
  });

  it("the Notes column is kept as written", () => {
    expect(exercise(1, 2, "Comp Bench").comments).toEqual(["wrist wraps helped"]);
  });

  it("an unreadable weight: sets done, no weight, text kept, and reported with its cell", () => {
    const row = exercise(1, 1, "TBar Row");
    expect(row.sets.every((s) => s.done && s.weight === null)).toBe(true);
    expect(row.loggedText).toEqual(["3 plates 25 10 5"]);
    expect(parsed.problems).toContainEqual({
      cell: "C8",
      where: "Week 1 › Wednesday (1st DL/3rd BP)",
      message: expect.stringContaining('"3 plates 25 10 5" isn\'t a weight per set'),
    });
  });

  it("N/A is skipped, not reported", () => {
    expect(setsOf(2, 1, "Comp Deadlift")[2]).toMatchObject({ done: true, weight: 210, rpe: null });
    expect(parsed.problems.filter((p) => p.cell.startsWith("R"))).toEqual([]);
  });
});

describe("what's already done", () => {
  // Exercise name → done flags of all its sets that day (its rows joined, in order).
  const doneIn = (w: number, d: number) =>
    Object.fromEntries(week(w).days[d - 1].exercises.map((e) => [e.name, setsOf(w, d, e.name).map((s) => s.done)]));

  it("days before the last logged day are done, even rows left blank (skipped)", () => {
    expect(doneIn(1, 2)["Preacher Curl Machine"]).toEqual([true, true, true]);
    expect(doneIn(2, 1)).toEqual({
      "Comp Deadlift": [true, true, true, true],
      "Belt Squat": [true, true, true],
      "TBar Row": [true, true, true],
    });
  });

  it("on the last logged day, only the logged rows are done (a session can be half finished)", () => {
    expect(doneIn(2, 2)).toEqual({
      "Comp Bench": [true, true],
      "Machine Press": [false, false, false],
      "Preacher Curl Machine": [false, false, false],
    });
  });

  it("everything after it is not done yet", () => {
    expect(doneIn(2, 3)["Wedge Deadlifts"]).toEqual([false]);
    expect(week(3).days.flatMap((d) => d.exercises.flatMap((e) => e.sets)).some((s) => s.done)).toBe(false);
  });

  it("the ignored block's logs don't count", () => {
    const onlyIgnoredLogged: string[][] = [];
    block(onlyIgnoredLogged, 0, "Week 1", { 4: ["230"] }, true);
    block(onlyIgnoredLogged, 6, "Week 1");
    const result = parseProgram(onlyIgnoredLogged);
    expect(result.weeks[0].days.flatMap((d) => d.exercises.flatMap((e) => e.sets)).some((s) => s.done)).toBe(false);
  });

  it("nothing logged anywhere → nothing done", () => {
    const grid: string[][] = [];
    block(grid, 0, "Week 1");
    expect(parseProgram(grid).weeks[0].days[0].exercises[0].sets[0].done).toBe(false);
  });
});

describe("problems", () => {
  it("a row that isn't sets×reps is reported with its cell and not imported", () => {
    const grid: string[][] = [];
    block(grid, 0, "Week 1");
    grid[11][1] = "2x?@6"; // Machine Press, row 12
    grid[12][1] = ""; // Preacher Curl, row 13
    const result = parseProgram(grid);
    expect(result.problems).toEqual([
      { cell: "B12", where: "Week 1 › Thursday", message: '"Machine Press": "2x?@6" isn\'t sets×reps (like 3x10@9), so it wasn\'t imported.' },
      { cell: "B13", where: "Week 1 › Thursday", message: '"Preacher Curl Machine" has no prescription, so it wasn\'t imported.' },
    ]);
    expect(result.weeks[0].days[1].exercises.map((e) => e.name)).toEqual(["Comp Bench"]);
  });

  it("an exercise above the first day heading is reported", () => {
    const grid: string[][] = [];
    block(grid, 0, "Week 1");
    grid[2][0] = "Warm up"; // replaces the Wednesday heading
    const result = parseProgram(grid);
    expect(result.problems[0]).toMatchObject({ cell: "A3", message: expect.stringContaining('"Warm up" is above the first day heading') });
  });

  it("a tab with no weeks says how a week should start", () => {
    const result = parseProgram([["Some notes"], ["Squat", "3x5@8"]]);
    expect(result.weeks).toEqual([]);
    expect(result.problems[0].message).toContain('"Week 1"');
  });

  it("are listed in sheet order: week blocks left to right, then top to bottom", () => {
    const grid: string[][] = [];
    block(grid, 0, "Week 1", { 13: ["8/8/2007"] }); // unreadable weight, Preacher Curl (row 13)
    block(grid, 6, "Week 2");
    grid[3][7] = "3x?"; // week 2, Comp Deadlift (row 4): unreadable prescription
    grid[4][1] = "nope"; // week 1, row 5
    expect(parseProgram(grid).problems.map((p) => p.cell)).toEqual(["B5", "C13", "H4"]);
  });

  it("the realistic tab has exactly one problem: the plates-and-numbers weight", () => {
    expect(parsed.problems.map((p) => p.cell)).toEqual(["C8"]);
  });
});

describe("a1", () => {
  it.each([
    [0, 0, "A1"],
    [13, 2, "C14"],
    [0, 25, "Z1"],
    [0, 26, "AA1"],
    [9, 27, "AB10"],
  ])("row %i col %i → %s", (row, col, ref) => {
    expect(a1(row, col)).toBe(ref);
  });
});
