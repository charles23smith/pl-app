import { useEffect, useState } from 'react'
import { getRecentWeights } from '../api/exercises'

// Recent weights for the chips. null = still loading.
// Fetched each time the sheet opens, so a weight saved a minute ago is already there.
// A failure just means no chips: they're a shortcut, typing still works, so we don't block logging
// with an error. (A real problem like an expired session shows up when the user saves.)
export function useRecentWeights(exerciseId: number): (number | string)[] | null {
  const [weights, setWeights] = useState<(number | string)[] | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getRecentWeights(exerciseId, controller.signal)
      .catch(() => [])
      .then((result) => {
        if (!controller.signal.aborted) setWeights(result)
      })
    return () => controller.abort() // sheet closed before the answer came: ignore it
  }, [exerciseId])

  return weights
}
