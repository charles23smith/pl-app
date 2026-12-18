import { parseLoggedWeights } from "./prescription.js";

// An accessory's weight written as text (#84): "1 100 plate and 2 hundreds", "stack 12". Accessories are
// loaded however the gym's machines allow, so a number in kg doesn't always fit. Main lifts always take a
// number: their weights drive the weekly increments and the backdown suggestions.

export const WEIGHT_TEXT_MAX = 60;

// Can this be one set's weight text? The same rule as the database's sets_weight_text_check. No "/": in
// the sheet's Weight cell it separates one set from the next ("stack 10/stack 12").
export function isWeightText(text: string): boolean {
  return text.length >= 1 && text.length <= WEIGHT_TEXT_MAX && !text.includes("/");
}

// A Weight cell that isn't numbers, as one text per set. "stack 10/stack 12" on 2 sets: one part each;
// "200 last set": the same text on every set. null when it can't be kept that way (a "/" that doesn't split
// into exactly one part per set, or text over 60 characters): it's then kept as a note, as before #84.
// separator: "," for a stacked tab (#64), whose sets are separated by commas ("stack 10, stack 12").
export function weightTextsPerSet(cell: string, sets: number, separator: "/" | "," = "/"): string[] | null {
  const text = cell.trim();
  if (text.includes(separator)) {
    const parts = text.split(separator).map((p) => p.trim());
    return parts.length === sets && parts.every(isWeightText) ? parts : null;
  }
  return isWeightText(text) ? Array<string>(sets).fill(text) : null;
}

// One set's part of the cell: a plain weight ("40", "40kg") is a number, anything else stays text.
export function weightOrText(part: string): { weight: number | null; weightText: string | null } {
  const read = parseLoggedWeights(part, 1);
  const weight = read.kind === "values" ? read.values[0] : null;
  return weight !== null ? { weight, weightText: null } : { weight: null, weightText: part };
}
