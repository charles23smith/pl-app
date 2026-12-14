import { useEffect, useRef, useState } from 'react'
import { ApiError, apiFetch } from '../api/client'
import { patchNotes } from '../api/dayExercises'
import { patchSet, type SetChanges } from '../api/sets'
import type { Day, WorkoutSet } from '../api/types'
import { findSet, replaceExercise, replaceSet } from './daySets'

// Every state the Today screen can be in. One union instead of separate isLoading/error/data flags,
// so impossible combinations (e.g. loading AND error) can't happen.
export type TodayState =
  | { status: 'loading' }
  | { status: 'ready'; day: Day }
  | { status: 'complete' } // 204: program exists, every set done
  | { status: 'no-program' } // 404: nothing imported yet
  | { status: 'logged-out' } // 401
  | { status: 'error'; message: string } // anything else (server error, network down)

// Which day to show: today's (the default), the program's last one, or a day by id.
export type DayTarget = 'today' | 'last' | number

// Calls the API and turns the outcome into the next screen state. No React here, so it's easy to test.
export async function fetchDay(target: DayTarget = 'today', signal?: AbortSignal): Promise<TodayState> {
  try {
    const day = await apiFetch<Day>(`/days/${target}`, { signal }) // /days/today, /days/last or /days/12
    return day ? { status: 'ready', day } : { status: 'complete' }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return { status: 'logged-out' }
    // Only /days/today's 404 means "nothing imported yet"; for a given day it means that day is gone.
    if (err instanceof ApiError && err.status === 404 && target === 'today') return { status: 'no-program' }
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
    void fetchDay('today', controller.signal).then((next) => {
      if (controller.signal.aborted) return
      if (next.status === 'logged-out') onUnauthorized()
      else setState(next)
    })
    return () => controller.abort()
  }, [onUnauthorized])

  // "Try again": show loading, then fetch. Runs from a click, not inside an effect.
  const reload = () => {
    setState({ status: 'loading' })
    void fetchDay('today').then((next) => {
      if (next.status === 'logged-out') onUnauthorized()
      else setState(next)
    })
  }

  // Stepping to another day. The day on screen stays until the next one arrives (no "Loading" flash).
  // A newer step cancels an older one, so tapping quickly can't leave you on the wrong day.
  const [navigating, setNavigating] = useState(false)
  const navigation = useRef<AbortController | null>(null)
  useEffect(() => () => navigation.current?.abort(), []) // a late answer after leaving Today is ignored

  const showDay = (target: DayTarget) => {
    navigation.current?.abort()
    const controller = new AbortController()
    navigation.current = controller
    const keepDayOnError = state.status === 'ready' // a failed step keeps you where you were
    setActionError(null)
    setNavigating(true)
    void fetchDay(target, controller.signal).then((next) => {
      if (controller.signal.aborted) return
      setNavigating(false)
      if (next.status === 'logged-out') return onUnauthorized()
      if (next.status === 'error' && keepDayOnError) return setActionError(`Couldn't open that day: ${next.message}`)
      setState(next)
    })
  }

  // Optimistic save: show the change at once, send it, then either keep the server's version
  // or put the old value back and explain why. Only the one set is touched, so other edits are safe.
  const [actionError, setActionError] = useState<string | null>(null)

  const saveSet = async (setId: number, changes: SetChanges) => {
    if (state.status !== 'ready') return
    const found = findSet(state.day, setId)
    if (!found) return
    const previous = found.set
    const optimistic: WorkoutSet = { ...previous, ...changes }

    // Swap in `next` only if the set still holds `expected`: if the user saved this set again
    // meanwhile, that newer value wins and this older response is ignored.
    const swap = (expected: WorkoutSet, next: WorkoutSet) =>
      setState((current) =>
        current.status === 'ready'
          ? { ...current, day: replaceSet(current.day, setId, (s) => (s === expected ? next : s)) }
          : current,
      )

    setActionError(null)
    swap(previous, optimistic) // 1. update the screen immediately
    try {
      const saved = await patchSet(setId, changes) // 2. tell the server
      swap(optimistic, saved) // 3a. use exactly what the server stored
    } catch (err) {
      swap(optimistic, previous) // 3b. undo
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      const reason = err instanceof ApiError ? err.message : "Can't reach the server"
      setActionError(`Couldn't save ${found.exercise.name} set ${previous.setNo}: ${reason}. Your change was undone.`)
    }
  }

  // Notes on an exercise, saved from the set sheet. Optimistic like a set: shown at once, put back with
  // an explanation if the server says no.
  const saveNotes = async (dayExerciseId: number, notes: string | null) => {
    if (state.status !== 'ready') return
    const exercise = state.day.exercises.find((e) => e.dayExerciseId === dayExerciseId)
    if (!exercise) return
    const previous = exercise.notes
    const setNotes = (expected: string | null, next: string | null) =>
      setState((current) =>
        current.status === 'ready'
          ? { ...current, day: replaceExercise(current.day, dayExerciseId, (e) => (e.notes === expected ? { ...e, notes: next } : e)) }
          : current,
      )

    setActionError(null)
    setNotes(previous, notes)
    try {
      const saved = await patchNotes(dayExerciseId, notes)
      setNotes(notes, saved.notes) // the server trims: use exactly what it stored
    } catch (err) {
      setNotes(notes, previous)
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      const reason = err instanceof ApiError ? err.message : "Can't reach the server"
      setActionError(`Couldn't save the notes for ${exercise.name}: ${reason}. Your change was undone.`)
    }
  }

  return { state, reload, showDay, navigating, saveSet, saveNotes, actionError, dismissActionError: () => setActionError(null) }
}
