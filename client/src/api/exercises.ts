import { apiFetch } from './client'

// GET /exercises/:id/recent-weights → up to 8 distinct weights, most recently used first. An accessory's
// weight written as text (#84) is a string: [40, "stack 12", 35].
export async function getRecentWeights(exerciseId: number, signal?: AbortSignal): Promise<(number | string)[]> {
  const body = await apiFetch<{ weights: (number | string)[] }>(`/exercises/${exerciseId}/recent-weights`, { signal })
  return body?.weights ?? []
}
