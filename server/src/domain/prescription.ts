// Reading single cells of the coach's sheet: the "Prescribed" cell and the logged "Weight" and "RPE"
// cells. Pure functions: text in, values out.

// "3x8-10@7-8" → 3 sets of 8–10 reps at RPE 7–8. Anything after @ that isn't an RPE ("-14%",
// "+10-15kg of top", "go up") stays as text in `intensity`; the full cell text is kept elsewhere anyway.
export type Prescription = {
  sets: number;
  repsMin: number;
  repsMax: number;
  rpeMin: number | null;
  rpeMax: number | null;
  intensity: string | null; // the text after @, as written
};

const NUMBER = String.raw`\d+(?:\.\d+)?`;
const PRESCRIPTION = new RegExp(String.raw`^(\d+)\s*[x×]\s*(\d+)(?:\s*-\s*(\d+))?\s*(?:@\s*(.*?))?$`, "i");
const RANGE = new RegExp(String.raw`^(${NUMBER})(?:\s*-\s*(${NUMBER}))?$`);

// Returns null when the cell isn't "<sets>x<reps>[@<intensity>]".
export function parsePrescription(text: string): Prescription | null {
  const m = PRESCRIPTION.exec(text.trim());
  if (!m) return null;
  const sets = Number(m[1]);
  const repsMin = Number(m[2]);
  const repsMax = m[3] ? Number(m[3]) : repsMin;
  if (sets < 1 || sets > 20 || repsMin < 1 || repsMax > 100 || repsMax < repsMin) return null;

  const intensity = m[4]?.trim() || null;
  const rpe = intensity === null ? null : rpeRange(intensity);
  return { sets, repsMin, repsMax, rpeMin: rpe?.[0] ?? null, rpeMax: rpe?.[1] ?? null, intensity };
}

// "9" → [9, 9]; "5-6" → [5, 6]; "-14%", "120kg", "12" → null (not an RPE).
function rpeRange(text: string): [number, number] | null {
  const m = RANGE.exec(text);
  if (!m) return null;
  const low = Number(m[1]);
  const high = m[2] ? Number(m[2]) : low;
  return isRpe(low) && isRpe(high) && low <= high ? [low, high] : null;
}

// The same limits the API enforces when a set is logged in the app (SPEC §7).
const isRpe = (n: number) => n >= 1 && n <= 10 && Number.isInteger(n * 2);
const isWeight = (n: number) => n >= 0 && n <= 2000 && Number.isInteger(n * 2);

// What a logged cell means for a row of `sets` sets:
//   values  → one value per set (null where the cell gives none)
//   skipped → the row was deliberately not done ("N/A", "skip")
//   unreadable → there's text, but not one we can trust as numbers: it's kept as written instead
export type Logged = { kind: "values"; values: (number | null)[] } | { kind: "skipped" } | { kind: "unreadable" };

const SKIPPED = /^(n\/?a|skip(ped)?|x|-+|didn'?t do|not done)$/i;

// Weight cell, kg. Seen in the real sheet:
//   "240"              → every set 240
//   "225/245/245", "212-225-225", "190/190"  → one per set (the count must match the sets)
//   "130 all sets"     → every set 130
//   "59/53/53 (kg)"    → brackets ignored
//   "3 plates 25 10 5", "4 plates", "8/8/2007" (a cell Google turned into a date) → unreadable
export function parseLoggedWeights(text: string, sets: number): Logged {
  const cell = withoutBrackets(text).toLowerCase();
  if (cell === "") return { kind: "values", values: Array(sets).fill(null) };
  if (SKIPPED.test(cell)) return { kind: "skipped" };
  if (/\blbs?\b|pounds?/.test(cell)) return { kind: "unreadable" }; // never convert units silently

  const allSets = new RegExp(String.raw`^(${NUMBER})\s*(?:kg)?\s*(?:for\s+)?all(?:\s+sets)?$`).exec(cell);
  if (allSets) return fill(Number(allSets[1]), sets, isWeight);

  const parts = cell.replace(/kg\b/g, " ").trim().split(/\s*[/,\-]\s*|\s+/);
  return perSet(parts, sets, isWeight);
}

// RPE cell. "6" → every set 6; "6-6.5" → a range for the whole row, given here as its higher end (the
// cautious reading, for comparing cells); the range itself is kept as logged (loggedRpeRange, #63);
// "6/7/7" → one per set. "13/12/11" (reps typed in the RPE column) → unreadable.
export function parseLoggedRpe(text: string, sets: number): Logged {
  const cell = withoutBrackets(text);
  if (cell === "") return { kind: "values", values: Array(sets).fill(null) };
  if (SKIPPED.test(cell)) return { kind: "skipped" };

  const range = RPE_RANGE.exec(cell);
  if (range) {
    const [low, high] = [Number(range[1]), Number(range[2])];
    return isRpe(low) && isRpe(high) && low <= high ? fill(high, sets, isRpe) : { kind: "unreadable" };
  }
  return perSet(cell.split(/\s*[/,]\s*|\s+/), sets, isRpe);
}

const RPE_RANGE = new RegExp(String.raw`^(${NUMBER})\s*[-\u2013]\s*(${NUMBER})$`);

// An RPE cell that's one range for the whole row (#63): "7-8" → [7, 8], kept as written rather than
// as 8. null for anything else, "8-8" included (that's just 8).
export function loggedRpeRange(text: string): [number, number] | null {
  const range = RPE_RANGE.exec(withoutBrackets(text));
  if (!range) return null;
  const [low, high] = [Number(range[1]), Number(range[2])];
  return isRpe(low) && isRpe(high) && low < high ? [low, high] : null;
}

function fill(value: number, sets: number, valid: (n: number) => boolean): Logged {
  return valid(value) ? { kind: "values", values: Array(sets).fill(value) } : { kind: "unreadable" };
}

// One number → every set; exactly one number per set → in order; anything else is unreadable
// (guessing which set a number belongs to would put wrong weights in the history).
function perSet(parts: string[], sets: number, valid: (n: number) => boolean): Logged {
  if (!parts.every((p) => new RegExp(`^${NUMBER}$`).test(p))) return { kind: "unreadable" };
  const numbers = parts.map(Number);
  if (!numbers.every(valid)) return { kind: "unreadable" };
  if (numbers.length === 1) return { kind: "values", values: Array(sets).fill(numbers[0]) };
  if (numbers.length === sets) return { kind: "values", values: numbers };
  return { kind: "unreadable" };
}

export function withoutBrackets(text: string): string {
  return text.replace(/\([^)]*\)?|\[[^\]]*\]?/g, " ").replace(/\s+/g, " ").trim();
}

// A backdown's % off the top set (#66), from the prescription: "2x4@-14%" → [14, 14]; "@-12-14%" → [12, 14];
// "@-10% of rep set", "@12% less" → [10, 10], [12, 12]. null for anything else, a "+5%" included.
export function backdownPct(prescription: string | null): [number, number] | null {
  const intensity = prescription === null ? null : parsePrescription(prescription)?.intensity;
  if (!intensity) return null;
  const text = intensity.toLowerCase().replace(/[−–]/g, "-");
  const m =
    new RegExp(String.raw`^-\s*(${NUMBER})(?:\s*%?\s*-\s*(${NUMBER}))?\s*%`).exec(text) ??
    new RegExp(String.raw`^(${NUMBER})(?:\s*%?\s*-\s*(${NUMBER}))?\s*%\s*(?:less|lighter|off|down)\b`).exec(text);
  if (!m) return null;
  const low = Number(m[1]);
  const high = m[2] ? Number(m[2]) : low;
  return low > 0 && high < 100 && low <= high ? [low, high] : null;
}
