import type { SetSave } from '../today/rowForm'
import { apiFetch } from './client'
import type { WorkoutSet } from './types'

export type RowSaved = { dayExerciseId: number; notes: string | null; sets: WorkoutSet[] }

// PATCH /day-exercises/:id → the whole row as saved: notes trimmed (empty becomes null), every set.
// One request for the row, saved all or nothing on the server.
export async function saveRow(dayExerciseId: number, changes: { sets?: SetSave[]; notes?: string | null }): Promise<RowSaved> {
  return (await apiFetch<RowSaved>(`/day-exercises/${dayExerciseId}`, { method: 'PATCH', body: JSON.stringify(changes) }))!
}
