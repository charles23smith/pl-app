import { apiFetch } from './client'
import type { WorkoutSet } from './types'

export type SetChanges = {
  weight: number | null
  reps: number | null
  rpe: number | null
  completed: boolean
}

// PATCH /sets/:id → the updated set as the server saved it.
export async function patchSet(id: number, changes: SetChanges): Promise<WorkoutSet> {
  return (await apiFetch<WorkoutSet>(`/sets/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }))!
}
