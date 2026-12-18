import { type Logged, loggedRpeRange, parseLoggedRpe, parseLoggedWeights } from "../domain/prescription.js";

// Writing a logged row back to the coach's sheet (#56). Pure: what the cells should say, and whether it's
// safe to write them. The rules, in order of importance:
// 1. Never write into the wrong row: if the row's Exercise or Prescribed cell (or a stacked tab's Weight in
//    KG cell, #64) changed, the coach moved rows, and nothing is written.
// 2. Never overwrite what someone typed: a cell is written only if it's empty, or still holds what the
//    app imported or last wrote there. Anything else is skipped and reported.
// 3. Never clear text the app didn't write: "Mark not done" empties a cell only if the app filled it.
// 4. Don't rewrite a cell that already says the same thing another way ("130 all sets" = "130").

export type Column = "weight" | "rpe" | "notes";
export const COLUMNS: Column[] = ["weight", "rpe", "notes"];
// The columns a row can be written to: all three, or no notes when the tab has no Notes column (#64).
export const columnsOf = (hasNotes: boolean): Column[] => (hasNotes ? COLUMNS : ["weight", "rpe"]);
// Between sets in a written cell: "225/245/245", or ", " in a stacked tab (#64).
export type SetSeparator = "/" | ", ";

// weightText: an accessory's weight written as text (#84), written to the sheet exactly as typed.
export type LoggedSet = { weight: number | null; weightText?: string | null; rpe: number | null; rpeMax?: number | null; completed: boolean };
export type KnownCell = { text: string; written: boolean }; // what the app last knew the cell held; did it write it
// loadText: a stacked tab's Weight in KG cell (#64); null in a side-by-side tab.
export type RowKnown = { nameText: string; prescribedText: string; loadText: string | null } & Record<Column, KnownCell>;
export type RowTexts = Record<Column, string>;
export type SheetNow = { name: string; prescribed: string; load: string | null } & RowTexts; // the cells as they are now

export type RowPlan =
  | { kind: "moved" }
  | { kind: "write"; writes: { column: Column; text: string }[]; skipped: Column[]; known: Record<Column, KnownCell> };

const fmt = (n: number) => String(n); // 142.5 → "142.5", 100 → "100"

// What the row's cells should say, in the sheet's own style. Only done sets count.
// Weight: "130" when every set is done at the same weight, otherwise one per done set: "225/245/245",
// "225/245" (2 of 3 done); an accessory's text as typed, "stack 12" or "stack 10/stack 12" (#84). RPE: "8" when they're all the same, otherwise "7/8/8"; a range as logged,
// "7-8" (#63). Notes as written. A stacked tab separates sets with ", " (#64): "110, 112.5, 112.5".
export function desiredTexts(sets: LoggedSet[], notes: string | null, separator: SetSeparator = "/"): RowTexts {
  const done = sets.filter((s) => s.completed);
  return {
    weight: perSet(done.map(weightText), done.length === sets.length, separator),
    rpe: perSet(done.map(rpeText), true, separator),
    notes: (notes ?? "").trim(),
  };
}

const weightText = (s: LoggedSet) => s.weightText ?? (s.weight === null ? null : fmt(s.weight));
const rpeText = (s: LoggedSet) => (s.rpe === null ? null : s.rpeMax != null ? `${fmt(s.rpe)}-${fmt(s.rpeMax)}` : fmt(s.rpe));

function perSet(values: (string | null)[], oneValueAllowed: boolean, separator: SetSeparator): string {
  const known = values.filter((v): v is string => v !== null);
  if (known.length === 0) return "";
  const allSame = known.length === values.length && known.every((v) => v === known[0]);
  return allSame && oneValueAllowed ? known[0] : known.join(separator);
}

// Do two cell texts say the same thing? Equal text, or (weight/RPE) the same numbers per set when read
// the way the import reads them: "130 all sets" and "130" are both 130 on every set.
export function sameCell(column: Column, a: string, b: string, setCount: number): boolean {
  const x = a.trim();
  const y = b.trim();
  if (x === y) return true;
  if (column === "notes" || x === "" || y === "") return false;
  const read = column === "weight" ? parseLoggedWeights : parseLoggedRpe;
  // "7-8" and "8" read as the same per-set number, but they say different things (#63)
  if (column === "rpe" && String(loggedRpeRange(x)) !== String(loggedRpeRange(y))) return false;
  return sameValues(read(x, setCount), read(y, setCount));
}

function sameValues(a: Logged, b: Logged): boolean {
  return a.kind === "values" && b.kind === "values" && a.values.every((v, i) => v === b.values[i]);
}

// Decides every cell of one row, from what the app knows, what it wants, and what the sheet says now.
// columns: the ones the row has (no notes in a tab without a Notes column, #64).
export function planRowWrite(known: RowKnown, desired: RowTexts, now: SheetNow, setCount: number, columns: Column[] = COLUMNS): RowPlan {
  const loadMoved = known.loadText !== null && (now.load ?? "").trim() !== known.loadText.trim();
  if (now.name.trim() !== known.nameText.trim() || now.prescribed.trim() !== known.prescribedText.trim() || loadMoved) {
    return { kind: "moved" };
  }

  const writes: { column: Column; text: string }[] = [];
  const skipped: Column[] = [];
  const next = { weight: known.weight, rpe: known.rpe, notes: known.notes };

  for (const column of columns) {
    const want = desired[column];
    const have = now[column];
    const k = known[column];
    if (sameCell(column, have, want, setCount)) {
      // Already right. Remember what the sheet says; it's still the app's only if it matches what the app wrote.
      next[column] = { text: have, written: k.written && sameCell(column, have, k.text, setCount) };
    } else if (want === "" && !k.written) {
      // Nothing to write, and the text there isn't the app's: leave it ("3 plates 25 10 5" stays).
    } else if (have.trim() === "" || sameCell(column, have, k.text, setCount)) {
      writes.push({ column, text: want });
      next[column] = { text: want, written: want !== "" };
    } else {
      skipped.push(column); // someone changed it in the sheet
    }
  }
  return { kind: "write", writes, skipped, known: next };
}

// Is the sheet behind the app? Worked out from what the app knows, without asking Google, so Today can
// show "Not in the sheet yet" after a failed write, even after a reload.
export function isPending(known: Record<Column, KnownCell>, desired: RowTexts, setCount: number, columns: Column[] = COLUMNS): boolean {
  return columns.some((column) => {
    const want = desired[column];
    if (sameCell(column, known[column].text, want, setCount)) return false;
    return !(want === "" && !known[column].written); // clearing text the app didn't write isn't owed
  });
}
