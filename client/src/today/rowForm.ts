import type { WorkoutSet } from '../api/types'
import { parseSetForm } from './setForm'

// The logging sheet for one row of the day (#55): the coach's sheet has one Weight, one RPE and one
// Notes cell per row, so a row is logged as a whole. Pure functions, so every rule here is unit tested.
//
// - 'same': one weight for every set ("130"), the usual case.
// - 'each': a weight per set ("225/245/245"). A box left empty means that set wasn't done.
// Reps and RPE are one value for the row, like the sheet; reps start at the target.

export type RowFields = {
  mode: 'same' | 'each'
  weight: string // 'same' mode
  weights: string[] // 'each' mode, one per set
  reps: string
  rpe: string
}

// One set as it's sent to PATCH /day-exercises/:id.
export type SetSave = { id: number; weight: number | null; reps: number | null; rpe: number | null; completed: boolean }

export type RowParse = { ok: true; sets: SetSave[] } | { ok: false; error: string }

const text = (n: number | null | undefined) => n?.toString() ?? ''

// Starting values: what's logged already. Opens in 'each' mode when the sets differ (different weights,
// or only some done), so nothing logged is hidden or flattened.
export function initialRowFields(sets: WorkoutSet[]): RowFields {
  const weights = sets.filter((s) => s.weight !== null).map((s) => s.weight)
  const differ = new Set(weights).size > 1
  const partlyDone = sets.some((s) => s.completed) && sets.some((s) => !s.completed)
  return {
    mode: sets.length > 1 && (differ || partlyDone) ? 'each' : 'same',
    weight: text(weights[0]),
    weights: sets.map((s) => text(s.weight)),
    reps: text(sets.find((s) => s.reps !== null)?.reps ?? sets[0]?.targetReps),
    rpe: text(sets.find((s) => s.rpe !== null)?.rpe),
  }
}

// Switching to 'each' copies the one weight into every box; switching back keeps the first weight given.
export function switchMode(fields: RowFields): RowFields {
  return fields.mode === 'same'
    ? { ...fields, mode: 'each', weights: fields.weights.map(() => fields.weight) }
    : { ...fields, mode: 'same', weight: fields.weights.find((w) => w.trim() !== '') ?? '' }
}

// Fields → what to save for every set of the row. `completed`: true for "Save & mark done" (or "Save" on a
// done row), false for "Mark not done".
export function parseRowForm(fields: RowFields, sets: WorkoutSet[], completed: boolean): RowParse {
  const row = parseSetForm({ weight: fields.mode === 'same' ? fields.weight : '', reps: fields.reps, rpe: fields.rpe })
  if (!row.ok) return row
  const { weight, reps, rpe } = row.values

  if (fields.mode === 'same') return { ok: true, sets: sets.map((s) => ({ id: s.id, weight, reps, rpe, completed })) }

  const saves: SetSave[] = []
  for (const [i, s] of sets.entries()) {
    const parsed = parseSetForm({ weight: fields.weights[i] ?? '', reps: '', rpe: '' })
    if (!parsed.ok) return { ok: false, error: `Set ${i + 1}: ${parsed.error}` }
    const w = parsed.values.weight
    // A set without a weight wasn't done: it keeps no reps or RPE either.
    saves.push({ id: s.id, weight: w, reps: w === null ? null : reps, rpe: w === null ? null : rpe, completed: completed && w !== null })
  }
  if (completed && saves.every((s) => !s.completed))
    return { ok: false, error: 'Enter a weight for at least one set, or use one weight for every set.' }
  return { ok: true, sets: saves }
}
