import { apiFetch } from './client'

// PATCH /day-exercises/:id → the notes as saved (trimmed; empty becomes null).
export async function patchNotes(dayExerciseId: number, notes: string | null): Promise<{ notes: string | null }> {
  return (await apiFetch<{ notes: string | null }>(`/day-exercises/${dayExerciseId}`, {
    method: 'PATCH',
    body: JSON.stringify({ notes }),
  }))!
}
