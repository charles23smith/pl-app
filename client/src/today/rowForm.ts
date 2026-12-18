import type { WorkoutSet } from '../api/types'
import { parseRpe, parseSetForm } from './setForm'

// The logging sheet for one row of the day (#55): the coach's sheet has one Weight, one RPE and one
// Notes cell per row, so a row is logged as a whole. Pure functions, so every rule here is unit tested.
//
// - 'same': one weight for every set ("130"), the usual case.
// - 'each': a weight per set ("225/245/245"). A box left empty means that set wasn't done.
// Reps and RPE are one value for the row, like the sheet; reps start at the target.
// On an accessory a weight can be text, "stack 12" (#84): kept as typed, written to the sheet as is.

export type RowFields = {
  mode: 'same' | 'each'
  weight: string // 'same' mode
  weights: string[] // 'each' mode, one per set
  reps: string
  rpe: string
}

// One set as it's sent to PATCH /day-exercises/:id.
export type SetSave = {
  id: number
  weight: number | null
  weightText: string | null // an accessory's weight as text (#84); weight is null then
  reps: number | null
  rpe: number | null
  rpeMax: number | null // a range: rpe–rpeMax (#63)
  completed: boolean
}

export type RowParse = { ok: true; sets: SetSave[] } | { ok: false; error: string }

const text = (n: number | null | undefined) => n?.toString() ?? ''
const weightOf = (s: WorkoutSet) => s.weightText ?? text(s.weight) // a number or an accessory's text (#84)

// An RPE as it's typed and as the coach writes it: "8", or a range "7-8".
export const rpeText = (rpe: number | null, rpeMax: number | null) => (rpe === null ? '' : rpeMax !== null ? `${rpe}-${rpeMax}` : `${rpe}`)

// The row's prescribed RPE, exactly as written ("8", "7-8"), for the "As prescribed" button (#63). null when
// the prescription has no RPE (a %, kg, or free text).
export function prescribedRpe(sets: WorkoutSet[]): string | null {
  const target = sets.find((s) => s.targetRpe !== null)
  if (!target || target.targetRpe === null) return null
  const { targetRpe: low, targetRpeMax: high } = target
  return rpeText(low, high !== null && high > low ? high : null) // "8-8" is just "8"
}

// Does the RPE box say what was prescribed? "7 - 8" counts as "7-8"; an empty box doesn't.
export function isAsPrescribed(rpe: string, sets: WorkoutSet[]): boolean {
  const prescribed = prescribedRpe(sets)
  const typed = parseRpe(rpe)
  if (prescribed === null || typed === 'invalid' || typed.rpe === null) return false
  return rpeText(typed.rpe, typed.rpeMax) === prescribed
}

// Starting values: what's logged already. Opens in 'each' mode when the sets differ (different weights,
// or only some done), so nothing logged is hidden or flattened. With nothing logged, the coach's weight
// when the sheet gives one ("110kg", #64), so the weight box starts at it.
export function initialRowFields(sets: WorkoutSet[]): RowFields {
  if (sets.every((s) => weightOf(s) === '') && sets.some((s) => s.targetWeight !== null)) {
    sets = sets.map((s) => (s.targetWeight === null ? s : { ...s, weight: s.targetWeight }))
  }
  const weights = sets.map(weightOf).filter((w) => w !== '')
  const differ = new Set(weights).size > 1
  const partlyDone = sets.some((s) => s.completed) && sets.some((s) => !s.completed)
  const logged = sets.find((s) => s.rpe !== null)
  return {
    mode: sets.length > 1 && (differ || partlyDone) ? 'each' : 'same',
    weight: weights[0] ?? '',
    weights: sets.map(weightOf),
    reps: text(sets.find((s) => s.reps !== null)?.reps ?? sets[0]?.targetReps),
    rpe: logged ? rpeText(logged.rpe, logged.rpeMax ?? null) : '',
  }
}

// Switching to 'each' copies the one weight into every box; switching back keeps the first weight given.
export function switchMode(fields: RowFields): RowFields {
  return fields.mode === 'same'
    ? { ...fields, mode: 'each', weights: fields.weights.map(() => fields.weight) }
    : { ...fields, mode: 'same', weight: fields.weights.find((w) => w.trim() !== '') ?? '' }
}

// Fields → what to save for every set of the row. `completed`: true for "Save & mark done" (or "Save" on a
// done row), false for "Mark not done". allowText: an accessory, whose weight can be text (#84).
export function parseRowForm(fields: RowFields, sets: WorkoutSet[], completed: boolean, allowText = false): RowParse {
  const row = parseSetForm({ weight: fields.mode === 'same' ? fields.weight : '', reps: fields.reps, rpe: fields.rpe }, allowText)
  if (!row.ok) return row
  const { weight, weightText, reps, rpe, rpeMax } = row.values

  if (fields.mode === 'same')
    return { ok: true, sets: sets.map((s) => ({ id: s.id, weight, weightText, reps, rpe, rpeMax, completed })) }

  const saves: SetSave[] = []
  for (const [i, s] of sets.entries()) {
    const parsed = parseSetForm({ weight: fields.weights[i] ?? '', reps: '', rpe: '' }, allowText)
    if (!parsed.ok) return { ok: false, error: `Set ${i + 1}: ${parsed.error}` }
    const { weight: w, weightText: wText } = parsed.values
    // A set without a weight wasn't done: it keeps no reps or RPE either.
    const done = w !== null || wText !== null
    saves.push({
      id: s.id,
      weight: w,
      weightText: wText,
      reps: done ? reps : null,
      rpe: done ? rpe : null,
      rpeMax: done ? rpeMax : null,
      completed: completed && done,
    })
  }
  if (completed && saves.every((s) => !s.completed))
    return { ok: false, error: 'Enter a weight for at least one set, or use one weight for every set.' }
  return { ok: true, sets: saves }
}
