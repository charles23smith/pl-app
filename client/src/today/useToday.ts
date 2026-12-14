import { useEffect, useState } from 'react'
import { ApiError, apiFetch } from '../api/client'
import type { Day } from '../api/types'

// Every state the Today screen can be in. One union instead of separate isLoading/error/data flags,
// so impossible combinations (e.g. loading AND error) can't happen.
export type TodayState =
  | { status: 'loading' }
  | { status: 'ready'; day: Day }
  | { status: 'complete' } // 204: program exists, every set done
  | { status: 'no-program' } // 404: nothing imported yet
  | { status: 'logged-out' } // 401
  | { status: 'error'; message: string } // anything else (server error, network down)

// Calls the API and turns the outcome into the next screen state. No React here, so it's easy to test.
export async function fetchToday(signal?: AbortSignal): Promise<TodayState> {
  try {
    const day = await apiFetch<Day>('/days/today', { signal })
    return day ? { status: 'ready', day } : { status: 'complete' }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return { status: 'logged-out' }
    if (err instanceof ApiError && err.status === 404) return { status: 'no-program' }
    if (err instanceof ApiError) return { status: 'error', message: err.message }
    return { status: 'error', message: "Can't reach the server. Check your connection." }
  }
}

// onUnauthorized: called on a 401 (session expired), so the app can show the Login screen.
export function useToday(onUnauthorized: () => void) {
  const [state, setState] = useState<TodayState>({ status: 'loading' })

  useEffect(() => {
    // Abort on unmount (and on React StrictMode's dev-only double run), so a late response is ignored.
    const controller = new AbortController()
    void fetchToday(controller.signal).then((next) => {
      if (controller.signal.aborted) return
      if (next.status === 'logged-out') onUnauthorized()
      else setState(next)
    })
    return () => controller.abort()
  }, [onUnauthorized])

  // "Try again": show loading, then fetch. Runs from a click, not inside an effect.
  const reload = () => {
    setState({ status: 'loading' })
    void fetchToday().then((next) => {
      if (next.status === 'logged-out') onUnauthorized()
      else setState(next)
    })
  }

  return { state, reload }
}
