import {
  type Logged,
  loggedRpeRange,
  parseLoggedRpe,
  parseLoggedWeights,
  parsePrescription,
  type Prescription,
  withoutBrackets,
} from "./prescription.js";
import { WEEKDAY, WEEKDAYS, weekdayOf } from "./weekdays.js";
import { weightTextsPerSet } from "./weightText.js";

// Turns one tab of the coach's sheet (one training block) into weeks → days → exercises → sets.
// Pure: cell values in, program and problems out. Nothing is saved here.
//
// The layout (#44):
// - Weeks sit SIDE BY SIDE. Each is a block of 5 columns, <heading> | Prescribed | Weight | RPE | Notes,
//   with free-form scratch notes between blocks (ignored). The heading is usually "Week N", but not
//   always ("Deload"): a block is recognised by "Prescribed" right next to its heading.
// - A block with "Ignore this week" just above it (or in its heading) is skipped.
// - In a block, days are stacked: a weekday heading ("Wednesday (1st DL/3rd BP)", sometimes with a
//   coach's note in the next cells), exercise rows, blank rows. A rest day is a heading + "Rest".
// - An exercise row: name | "3x10@9" | logged weight | logged RPE | notes.

export type ImportedSet = {
  setNo: number;
  prescription: string; // the cell exactly as written, e.g. "1x1@+10-15kg of top"
  repsMin: number;
  repsMax: number;
  rpeMin: number | null;
  rpeMax: number | null;
  done: boolean;
  weight: number | null;
  // This set's part of a Weight cell that isn't numbers ("stack 12", #84). Saved as the set's weight if
  // the exercise is an accessory; the parser doesn't know categories, the preview decides them.
  weightText: string | null;
  rpe: number | null;
  loggedRpeMax: number | null; // a logged range, "6-6.5": rpe 6, loggedRpeMax 6.5 (#63)
  cell: string; // the row's Weight cell, e.g. "C14": where results are written back later
};

// Where a sheet row is, and what its cells held at import (#56). Results are written back to weight,
// rpe and notes; name and prescribed are read first, to be sure the row hasn't moved since.
export type SheetCell = { cell: string; text: string }; // "C14", and the cell as shown in the sheet
export type SheetRow = { name: SheetCell; prescribed: SheetCell; weight: SheetCell; rpe: SheetCell; notes: SheetCell };

export type ImportedExercise = {
  name: string; // without the bracketed part: "Belt Squat"
  note: string | null; // the bracketed part: "Make it squatty"
  comments: string[]; // the Notes column, as written
  loggedText: string[]; // logged cells that couldn't be read as numbers, kept as written
  // A Weight cell that isn't numbers but can be kept as each set's weight (#84): split into the sets'
  // weightText. For an accessory that's its weight; for a main lift it's kept as loggedText, as before.
  weightText: string | null;
  sets: ImportedSet[];
  sheetRow: SheetRow;
};

// `day` counts training days only ("Day 2" is the same session every week: what prefill matches on);
// `position` is the day's place in the week as the sheet lays it out, rest days included (#65).
export type ImportedDay = { day: number; position: number; name: string; note: string | null; exercises: ImportedExercise[] };
// A rest day (#65): "Sunday" + "Rest", or an empty "Sunday" heading (`listed`), or a weekday the sheet
// skips altogether, e.g. Friday between Thursday and Saturday (#69: added, `listed: false`).
export type RestDay = { position: number; name: string; note: string | null; listed: boolean };
export type ImportedWeek = { week: number; label: string; cell: string; days: ImportedDay[]; restDays: RestDay[] };
// textWeightFor: the exercise whose Weight cell this is, when the text can be kept as its weight (#84): the
// problem goes away if that exercise is an accessory.
export type SheetProblem = { cell: string; where: string; message: string; textWeightFor?: string };
export type ParsedProgram = {
  weeks: ImportedWeek[];
  skipped: { label: string; cell: string }[]; // blocks marked "Ignore this week"
  problems: SheetProblem[]; // rows that weren't imported, or were imported without some values
};

const WEEK_HEADING = /^week\s*(\d+)\s*(?:\(.*\))?$/i;
const REST = /^rest\b/i;
const REST_ONLY = /^rest\s*(?:day)?[.!]?$/i;
const IGNORE = /\bignore\b/i;
const PRESCRIBED = /^prescri/i;

type Grid = { get(row: number, col: number): string; rows: number; cols: number };

type Columns = { name: number; prescribed: number; weight: number; rpe: number; notes: number };

type Row = {
  name: string;
  note: string | null;
  prescription: Prescription;
  prescriptionText: string;
  weightText: string;
  rpeText: string;
  comment: string;
  hasLog: boolean;
  weightCell: string;
  rpeCell: string;
  sheetRow: SheetRow;
};

// `tried`: the heading had exercise rows under it, even if none could be read (then it isn't a rest day).
type DraftDay = { name: string; note: string | null; rest: boolean; listed: boolean; tried: boolean; rows: Row[]; where: string };
type DraftWeek = { label: string; cell: string; days: DraftDay[] };

export function parseProgram(values: string[][]): ParsedProgram {
  const grid = toGrid(values);
  const problems: SheetProblem[] = [];
  const skipped: ParsedProgram["skipped"] = [];
  const drafts: DraftWeek[] = [];

  for (const anchor of findWeekHeadings(grid)) {
    const label = grid.get(anchor.row, anchor.col);
    const cell = a1(anchor.row, anchor.col);
    if (isIgnored(grid, anchor.row, anchor.col)) {
      skipped.push({ label, cell });
      continue;
    }
    drafts.push(readWeek(grid, anchor, label, cell, problems));
  }

  const weeks = finishWeeks(drafts, problems);
  if (weeks.length === 0 && problems.length === 0) {
    problems.push({
      cell: "A1",
      where: "Tab",
      message: 'No week found. Each week should start with a heading like "Week 1", with "Prescribed" in the next cell.',
    });
  }
  // In sheet order (week blocks left to right, then top to bottom), so the list can be worked through
  // alongside the sheet.
  problems.sort((a, b) => cellOrder(a.cell) - cellOrder(b.cell));
  return { weeks, skipped, problems };
}

// ---- Finding the week blocks ----

type Anchor = { row: number; col: number; endRow: number };

// Every block heading, left to right (that's the order of the weeks): a cell with "Prescribed" right
// next to it ("Week 1", "Deload"), or a "Week N" cell on its own. Only the cell IMMEDIATELY to the left
// of "Prescribed" counts, so the previous block's "Notes" header is never taken for a heading.
// A block runs down to the next heading in the same column, or the end of the tab.
function findWeekHeadings(grid: Grid): Anchor[] {
  const found: { row: number; col: number }[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const cell = grid.get(row, col);
      if (cell === "") continue;
      if (PRESCRIBED.test(grid.get(row, col + 1)) || WEEK_HEADING.test(cell)) found.push({ row, col });
    }
  }
  found.sort((a, b) => a.col - b.col || a.row - b.row);
  return found.map((a) => {
    const below = found.find((b) => b.col === a.col && b.row > a.row);
    return { ...a, endRow: below ? below.row : grid.rows };
  });
}

// "Ignore this week" in the heading cell, or in one of the two rows just above the block.
function isIgnored(grid: Grid, row: number, col: number): boolean {
  if (IGNORE.test(grid.get(row, col))) return true;
  for (let r = Math.max(0, row - 2); r < row; r++) {
    for (let c = col; c < col + 5; c++) if (IGNORE.test(grid.get(r, c))) return true;
  }
  return false;
}

// The heading row names the columns; if a label is missing, the usual position is assumed.
function findColumns(grid: Grid, row: number, col: number): Columns {
  const find = (label: RegExp, fallback: number) => {
    for (let c = col + 1; c <= col + 6; c++) if (label.test(grid.get(row, c))) return c;
    return col + fallback;
  };
  return {
    name: col,
    prescribed: find(PRESCRIBED, 1),
    weight: find(/^weight/i, 2),
    rpe: find(/^rpe/i, 3),
    notes: find(/^notes?/i, 4),
  };
}

// ---- Reading one week ----

function readWeek(grid: Grid, anchor: Anchor, label: string, cell: string, problems: SheetProblem[]): DraftWeek {
  const cols = findColumns(grid, anchor.row, anchor.col);
  const days: DraftDay[] = [];
  let day: DraftDay | null = null;

  for (let row = anchor.row + 1; row < anchor.endRow; row++) {
    const name = grid.get(row, cols.name);
    if (name === "") continue; // blank row between days

    if (WEEKDAY.test(name)) {
      const note = [cols.prescribed, cols.weight, cols.rpe, cols.notes].map((c) => grid.get(row, c)).filter(Boolean).join(" ");
      day = { name, note: note || null, rest: false, listed: true, tried: false, rows: [], where: `${label} › ${name}` };
      days.push(day);
      continue;
    }

    if (!day) {
      problems.push({ cell: a1(row, cols.name), where: label, message: `"${name}" is above the first day heading, so it wasn't imported.` });
      continue;
    }

    if (REST.test(name) && day.rows.length === 0) {
      day.rest = true;
      // Anything written on the "Rest" row ("Rest (walk 30 min)", a note beside it) joins the day's note.
      const extra = [REST_ONLY.test(name) ? "" : name, ...[cols.prescribed, cols.weight, cols.rpe, cols.notes].map((c) => grid.get(row, c))];
      day.note = [day.note, ...extra].filter(Boolean).join(" · ") || null;
      continue;
    }
    day.tried = true;

    const prescriptionText = grid.get(row, cols.prescribed);
    const prescription = parsePrescription(prescriptionText);
    if (!prescription) {
      problems.push({
        cell: a1(row, cols.prescribed),
        where: day.where,
        message: prescriptionText
          ? `"${name}": "${prescriptionText}" isn't sets×reps (like 3x10@9), so it wasn't imported.`
          : `"${name}" has no prescription, so it wasn't imported.`,
      });
      continue;
    }

    const weightText = grid.get(row, cols.weight);
    const rpeText = grid.get(row, cols.rpe);
    day.rows.push({
      name: withoutBrackets(name) || name,
      note: bracketNote(name),
      prescription,
      prescriptionText,
      weightText,
      rpeText,
      comment: grid.get(row, cols.notes),
      hasLog: weightText !== "" || rpeText !== "",
      weightCell: a1(row, cols.weight),
      rpeCell: a1(row, cols.rpe),
      sheetRow: {
        name: { cell: a1(row, cols.name), text: name },
        prescribed: { cell: a1(row, cols.prescribed), text: prescriptionText },
        weight: { cell: a1(row, cols.weight), text: weightText },
        rpe: { cell: a1(row, cols.rpe), text: rpeText },
        notes: { cell: a1(row, cols.notes), text: grid.get(row, cols.notes) },
      },
    });
  }
  return { label, cell, days };
}

// ---- Numbering, what's already done, merging rows into exercises ----

function finishWeeks(drafts: DraftWeek[], problems: SheetProblem[]): ImportedWeek[] {
  // Rest days are kept in their place (#65) but aren't numbered: day numbers count training days only, so
  // "day 2" is the same session in every week (that's what prefill matches on). An empty heading is a rest
  // day too (#69). A heading whose rows couldn't be read is dropped: its rows are reported as problems.
  const kept = drafts
    .map((w) => ({
      ...w,
      days: w.days
        .map((d) => (d.rows.length === 0 && !d.tried ? { ...d, rest: true } : d))
        .filter((d) => d.rest || d.rows.length > 0),
    }))
    .filter((w) => w.days.some((d) => !d.rest)); // a week of nothing but rest isn't a week to train
  const training = kept.map((w) => ({ ...w, days: w.days.filter((d) => !d.rest) }));

  // What's already done: everything before the LAST day with anything logged is in the past (a row
  // left blank there was skipped); on that last day only the logged rows are done, so a session
  // that's half finished continues where it stopped.
  const order = training.flatMap((w) => w.days);
  const lastLogged = order.findLastIndex((d) => d.rows.some((r) => r.hasLog));
  const stateOf = (d: DraftDay) => {
    const index = order.indexOf(d);
    return index < lastLogged ? "past" : index === lastLogged ? "current" : "future";
  };

  return withSkippedDaysAsRest(kept).map((w, i) => {
      const days: ImportedDay[] = [];
      const restDays: RestDay[] = [];
      w.days.forEach((d, j) => {
        const position = j + 1;
        if (d.rest) restDays.push({ position, name: d.name, note: d.note, listed: d.listed });
        else days.push({ day: days.length + 1, position, name: d.name, note: d.note, exercises: toExercises(d, stateOf(d), problems) });
      });
      // Weeks are numbered by position: a repeated "Week 1" label can't clash.
      return { week: i + 1, label: w.label, cell: w.cell, days, restDays };
    });
}

// ---- Weekdays the sheet skips are rest days (#69) ----

// A week starts on its first listed day. Each listed day sits some days after that start (Wed 0, Thu 1,
// Sat 3, Mon 5), and the days in the gaps are rest days: before the next listed day, and after the last
// one up to the day before the next week starts (the block's last week: a full 7 days).
// Nothing is added to a week whose days aren't in weekday order (Wed, Thu, Sun, Sat): which days were
// skipped can't be known, and a guess could add a "Saturday" rest day before the real Saturday.
function withSkippedDaysAsRest(weeks: DraftWeek[]): DraftWeek[] {
  return weeks.map((week, i) => {
    // Every heading here starts with a weekday: that's how headings are found.
    const start = weekdayOf(week.days[0].name)!;
    const offset = (heading: string) => (weekdayOf(heading)! - start + 7) % 7;
    const offsets = week.days.map((d) => offset(d.name));
    if (offsets.some((o, j) => j > 0 && o < offsets[j - 1])) return week;

    const nextStart = weeks[i + 1]?.days[0];
    const lastOffset = nextStart ? (offset(nextStart.name) + 6) % 7 : 6; // the day before the next week's first
    const rest = (o: number): DraftDay => {
      const name = WEEKDAYS[(start + o) % 7];
      return { name, note: null, rest: true, listed: false, tried: false, rows: [], where: `${week.label} › ${name}` };
    };

    const days: DraftDay[] = [];
    let expected = 0; // the next day of the week not yet accounted for
    week.days.forEach((d, j) => {
      for (; expected < offsets[j]; expected++) days.push(rest(expected));
      days.push(d);
      expected = Math.max(expected, offsets[j] + 1); // a second heading on the same weekday adds nothing
    });
    for (; expected <= lastOffset; expected++) days.push(rest(expected));
    return { ...week, days };
  });
}

// One exercise per sheet row, exactly as the coach laid it out (#55). A top set and its back-off sets are
// separate rows ("Comp Deadlift" 1x1@8, then "Comp Deadlift" 2x4@-14%), so they stay separate: each row
// has its own Weight, RPE and Notes cells, which is what logging and writing back work with.
function toExercises(day: DraftDay, state: "past" | "current" | "future", problems: SheetProblem[]): ImportedExercise[] {
  const exercises: ImportedExercise[] = [];
  for (const row of day.rows) {
    const exercise: ImportedExercise = {
      name: row.name,
      note: row.note,
      comments: [],
      loggedText: [],
      weightText: null,
      sets: [],
      sheetRow: row.sheetRow,
    };
    exercises.push(exercise);
    if (row.comment) exercise.comments.push(row.comment);

    const done = state === "past" || (state === "current" && row.hasLog);
    const count = row.prescription.sets;
    const weightLog = done ? parseLoggedWeights(row.weightText, count) : null;
    const texts = weightLog?.kind === "unreadable" ? weightTextsPerSet(row.weightText, count) : null; // #84
    const weights = weightLog ? readLogged(weightLog, row, "weight", day, problems, exercise, texts !== null) : [];
    const rpes = done ? readLogged(parseLoggedRpe(row.rpeText, count), row, "rpe", day, problems, exercise) : [];
    const rpeRange = done ? loggedRpeRange(row.rpeText) : null; // kept as a range, not as its higher end (#63)

    for (let i = 0; i < count; i++) {
      exercise.sets.push({
        setNo: i + 1,
        prescription: row.prescriptionText,
        repsMin: row.prescription.repsMin,
        repsMax: row.prescription.repsMax,
        rpeMin: row.prescription.rpeMin,
        rpeMax: row.prescription.rpeMax,
        done,
        weight: weights[i] ?? null,
        weightText: texts?.[i] ?? null,
        rpe: rpeRange ? rpeRange[0] : (rpes[i] ?? null),
        loggedRpeMax: rpeRange ? rpeRange[1] : null,
        cell: row.weightCell,
      });
    }
  }
  return exercises;
}

// The logged values per set; text that isn't numbers is kept on the exercise and reported.
// asText (#84): the Weight cell can be each set's weight as text, if the exercise turns out to be an
// accessory. It's still reported: the preview hides the problem once the exercise is an accessory.
function readLogged(
  logged: Logged,
  row: Row,
  column: "weight" | "rpe",
  day: DraftDay,
  problems: SheetProblem[],
  exercise: ImportedExercise,
  asText = false,
): (number | null)[] {
  if (logged.kind === "values") return logged.values;
  if (logged.kind === "unreadable") {
    const text = column === "weight" ? row.weightText : row.rpeText;
    if (asText) exercise.weightText = text;
    else exercise.loggedText.push(text);
    problems.push({
      cell: column === "weight" ? row.weightCell : row.rpeCell,
      where: day.where,
      message: `"${row.name}": "${text}" isn't ${column === "weight" ? "a weight per set" : "an RPE"}. The sets are imported as done, with the text kept as a note.`,
      ...(asText && { textWeightFor: row.name }),
    });
  }
  return [];
}

// ---- Helpers ----


function bracketNote(name: string): string | null {
  const notes = [...name.matchAll(/\(([^)]*)\)?|\[([^\]]*)\]?/g)].map((m) => (m[1] ?? m[2] ?? "").trim()).filter(Boolean);
  return notes.length > 0 ? notes.join("; ") : null;
}

function toGrid(values: string[][]): Grid {
  return {
    get: (row, col) => (values[row]?.[col] ?? "").trim(),
    rows: values.length,
    cols: Math.max(0, ...values.map((r) => r.length)),
  };
}

// "C14" → a number that sorts by column first, then row.
function cellOrder(ref: string): number {
  const [, letters = "A", digits = "1"] = /^([A-Z]+)(\d+)$/.exec(ref) ?? [];
  const col = [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  return col * 1_000_000 + Number(digits);
}

// 0-based row/column → "C14".
export function a1(row: number, col: number): string {
  let letters = "";
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return `${letters}${row + 1}`;
}
