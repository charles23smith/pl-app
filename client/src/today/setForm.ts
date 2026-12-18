// Turns the sheet's text fields into numbers. Light checks for instant feedback only:
// the server validates again and stays the authority (same limits as SPEC.md §7).

import { WEIGHT_UNIT } from './format'

export type SetFormFields = { weight: string; reps: string; rpe: string }
export type SetFormValues = { weight: number | null; weightText: string | null; reps: number | null; rpe: number | null; rpeMax: number | null }
export type ParseResult = { ok: true; values: SetFormValues } | { ok: false; error: string }

// "" → null. Accepts "182,5": some phone keyboards show a comma as the decimal key.
function toNumber(text: string): number | null | 'invalid' {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : 'invalid'
}

const isHalfStep = (n: number) => Number.isInteger(n * 2)

// An accessory's weight written as text (#84): the same limits as the server.
export const WEIGHT_TEXT_MAX = 60

// allowText: the row is an accessory, so a weight that isn't a number is kept as text (#84).
export function parseSetForm(fields: SetFormFields, allowText = false): ParseResult {
  const typed = fields.weight.trim()
  const asNumber = toNumber(typed)
  if (allowText && asNumber === 'invalid') {
    if (typed.includes('/')) return { ok: false, error: 'Weight text can’t contain “/”. For a different weight per set, give each set its own box.' }
    if (typed.length > WEIGHT_TEXT_MAX) return { ok: false, error: `Weight text must be at most ${WEIGHT_TEXT_MAX} characters.` }
  }
  const weightText = allowText && asNumber === 'invalid' ? typed : null
  const weight = weightText === null ? asNumber : null
  if (weight === 'invalid' || (weight !== null && (weight < 0 || weight > 2000 || !isHalfStep(weight))))
    return { ok: false, error: `Weight must be 0–2000 ${WEIGHT_UNIT}, in steps of 0.5.` }

  const reps = toNumber(fields.reps)
  if (reps === 'invalid' || (reps !== null && (!Number.isInteger(reps) || reps < 0 || reps > 100)))
    return { ok: false, error: 'Reps must be a whole number from 0 to 100.' }

  const rpe = parseRpe(fields.rpe)
  if (rpe === 'invalid') return { ok: false, error: 'RPE must be 1–10 in steps of 0.5, or a range like 7-8.' }

  return { ok: true, values: { weight, weightText, reps, ...rpe } }
}

// "8" → 8; "7-8" (or "7–8", "7 - 8") → the range 7 to 8, kept as a range (#63); "8-8" → 8; "" → none.
export function parseRpe(text: string): { rpe: number | null; rpeMax: number | null } | 'invalid' {
  const isRpe = (n: number | null | 'invalid'): n is number => typeof n === 'number' && n >= 1 && n <= 10 && isHalfStep(n)
  const parts = text.split(/[-–]/)
  if (parts.length === 2) {
    const [low, high] = parts.map(toNumber)
    if (!isRpe(low) || !isRpe(high) || low > high) return 'invalid'
    return { rpe: low, rpeMax: high > low ? high : null }
  }
  const one = toNumber(text)
  if (one === null) return { rpe: null, rpeMax: null }
  return isRpe(one) ? { rpe: one, rpeMax: null } : 'invalid'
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
