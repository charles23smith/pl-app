import type { SetSave } from '../today/rowForm'
import { apiFetch } from './client'
import type { SheetState, WorkoutSet } from './types'

// sheet: the row was then written to the coach's sheet; null if it isn't from a sheet.
export type RowSaved = { dayExerciseId: number; notes: string | null; sets: WorkoutSet[]; sheet: SheetState | null }

// PATCH /day-exercises/:id → the whole row as saved: notes trimmed (empty becomes null), every set.
// One request for the row, saved all or nothing on the server.
export async function saveRow(dayExerciseId: number, changes: { sets?: SetSave[]; notes?: string | null }): Promise<RowSaved> {
  return (await apiFetch<RowSaved>(`/day-exercises/${dayExerciseId}`, { method: 'PATCH', body: JSON.stringify(changes) }))!
}

// POST /day-exercises/:id/sheet → writes the row to the coach's sheet again ("Write to sheet").
export async function writeRowToSheet(dayExerciseId: number): Promise<SheetState | null> {
  return (await apiFetch<{ sheet: SheetState | null }>(`/day-exercises/${dayExerciseId}/sheet`, { method: 'POST' }))!.sheet
}

// PATCH /day-exercises/:id { topRowId, topSetNo } → a backdown row's top set (#66): an earlier row of the day
// and one of its sets (null: the heaviest). topRowId null goes back to the guessed one.
export async function setTopSet(dayExerciseId: number, topRowId: number | null, topSetNo: number | null): Promise<void> {
  await apiFetch(`/day-exercises/${dayExerciseId}`, { method: 'PATCH', body: JSON.stringify({ topRowId, topSetNo }) })
}
