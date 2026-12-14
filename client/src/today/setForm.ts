// Turns the sheet's text fields into numbers. Light checks for instant feedback only:
// the server validates again and stays the authority (same limits as SPEC.md §7).

import { WEIGHT_UNIT } from './format'

export type SetFormFields = { weight: string; reps: string; rpe: string }
export type SetFormValues = { weight: number | null; reps: number | null; rpe: number | null }
export type ParseResult = { ok: true; values: SetFormValues } | { ok: false; error: string }

// "" → null. Accepts "182,5": some phone keyboards show a comma as the decimal key.
function toNumber(text: string): number | null | 'invalid' {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : 'invalid'
}

const isHalfStep = (n: number) => Number.isInteger(n * 2)

export function parseSetForm(fields: SetFormFields): ParseResult {
  const weight = toNumber(fields.weight)
  if (weight === 'invalid' || (weight !== null && (weight < 0 || weight > 2000 || !isHalfStep(weight))))
    return { ok: false, error: `Weight must be 0–2000 ${WEIGHT_UNIT}, in steps of 0.5.` }

  const reps = toNumber(fields.reps)
  if (reps === 'invalid' || (reps !== null && (!Number.isInteger(reps) || reps < 0 || reps > 100)))
    return { ok: false, error: 'Reps must be a whole number from 0 to 100.' }

  const rpe = toNumber(fields.rpe)
  if (rpe === 'invalid' || (rpe !== null && (rpe < 1 || rpe > 10 || !isHalfStep(rpe))))
    return { ok: false, error: 'RPE must be 1–10, in steps of 0.5.' }

  return { ok: true, values: { weight, reps, rpe } }
}

export const WEIGHT_STEP = 2.5 // kg per tap of −/+ : the smallest jump with standard plates (1.25 kg a side)

// −2.5 / +2.5. Steps from what's in the field; if it's empty (or not a number), steps from `fallback`
// (the last weight used), so on an empty field "+2.5" means "2.5 more than last time". Kept within 0–2000.
export function stepWeight(text: string, delta: number, fallback: number | null): string {
  const current = toNumber(text)
  const base = typeof current === 'number' ? current : (fallback ?? 0)
  return String(Math.min(2000, Math.max(0, base + delta)))
}

// Field text → number for comparing with a chip (null if empty or not a number).
export function weightValue(text: string): number | null {
  const value = toNumber(text)
  return typeof value === 'number' ? value : null
}

// Starting values for the fields: what's already logged, otherwise the target reps (one less thing to type).
export function initialFields(set: {
  weight: number | null
  reps: number | null
  rpe: number | null
  targetReps: number | null
}): SetFormFields {
  return {
    weight: set.weight?.toString() ?? '',
    reps: (set.reps ?? set.targetReps)?.toString() ?? '',
    rpe: set.rpe?.toString() ?? '',
  }
}
