import { apiFetch } from './client'
import type { Category } from './types'

// GET /exercises/:id/recent-weights → up to 8 distinct weights, most recently used first. An accessory's
// weight written as text (#84) is a string: [40, "stack 12", 35].
export async function getRecentWeights(exerciseId: number, signal?: AbortSignal): Promise<(number | string)[]> {
  const body = await apiFetch<{ weights: (number | string)[] }>(`/exercises/${exerciseId}/recent-weights`, { signal })
  return body?.weights ?? []
}

// PATCH /exercises/:id { category } (#97): the exercise's category, everywhere it's used. Choosing the one it
// already has confirms it. 409: a main lift for an exercise whose weights are written as text (#84).
export async function setExerciseCategory(exerciseId: number, category: Category): Promise<void> {
  await apiFetch(`/exercises/${exerciseId}`, { method: 'PATCH', body: JSON.stringify({ category }) })
}
