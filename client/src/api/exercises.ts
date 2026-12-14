import { apiFetch } from './client'

// GET /exercises/:id/recent-weights → up to 8 distinct weights, most recently used first.
export async function getRecentWeights(exerciseId: number, signal?: AbortSignal): Promise<number[]> {
  const body = await apiFetch<{ weights: number[] }>(`/exercises/${exerciseId}/recent-weights`, { signal })
  return body?.weights ?? []
}
