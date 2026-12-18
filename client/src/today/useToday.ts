import { useEffect, useRef, useState } from 'react'
import { ApiError, apiFetch } from '../api/client'
import { saveRow as saveRowApi, setTopSet as setTopSetApi, writeRowToSheet } from '../api/dayExercises'
import { setExerciseCategory } from '../api/exercises'
import { setProgramStart } from '../api/programs'
import { localToday } from '../dates'
import type { Category, Day, DayExercise } from '../api/types'
import { findExercise, replaceExercise } from './daySets'
import type { SetSave } from './rowForm'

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
    // /days/today, /days/last or /days/12, with the phone's date (for a suggested start date, #73)
    const day = await apiFetch<Day>(`/days/${target}?today=${localToday()}`, { signal })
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

  // The banner under the day's title: a save or a step to another day that didn't work.
  const [actionError, setActionError] = useState<string | null>(null)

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

  // Optimistic save of one row (#55): show the change at once, send it, then either keep the server's
  // version or put the old row back and explain why. Only that row is touched, so other edits are safe.
  const saveRow = async (dayExerciseId: number, sets: SetSave[], notes?: string | null) => {
    if (state.status !== 'ready') return
    const previous = findExercise(state.day, dayExerciseId)
    if (!previous) return
    const bySetId = new Map(sets.map((s) => [s.id, s]))
    const optimistic: DayExercise = {
      ...previous,
      // Every save also writes the row to the coach's sheet: show that it's on its way.
      sheet: previous.sheet && { pending: true, writing: true },
      notes: notes === undefined ? previous.notes : notes,
      sets: previous.sets.map((s) => {
        const change = bySetId.get(s.id)
        return change ? { ...s, ...change } : s
      }),
    }

    // Swap in `next` only if the row still holds `expected`: if the user saved this row again
    // meanwhile, that newer version wins and this older response is ignored.
    const swap = (expected: DayExercise, next: DayExercise) =>
      setState((current) =>
        current.status === 'ready'
          ? { ...current, day: replaceExercise(current.day, dayExerciseId, (e) => (e === expected ? next : e)) }
          : current,
      )

    setActionError(null)
    swap(previous, optimistic) // 1. update the screen immediately
    try {
      const saved = await saveRowApi(dayExerciseId, notes === undefined ? { sets } : { sets, notes }) // 2. tell the server
      swap(optimistic, { ...optimistic, notes: saved.notes, sets: saved.sets, sheet: saved.sheet }) // 3a. use exactly what the server stored
    } catch (err) {
      swap(optimistic, previous) // 3b. undo
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      const reason = err instanceof ApiError ? err.message : "Can't reach the server"
      setActionError(`Couldn't save ${previous.name}: ${reason}. Your change was undone.`)
    }
  }

  // "Write to sheet": try writing a row to the coach's sheet again (after a failed or skipped write).
  const writeToSheet = async (dayExerciseId: number) => {
    const setSheet = (sheet: DayExercise['sheet']) =>
      setState((current) =>
        current.status === 'ready' ? { ...current, day: replaceExercise(current.day, dayExerciseId, (e) => ({ ...e, sheet })) } : current,
      )
    setSheet({ pending: true, writing: true })
    try {
      setSheet(await writeRowToSheet(dayExerciseId))
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      const reason = err instanceof ApiError ? err.message : "Can't reach the server"
      setSheet({ pending: true, message: `Not written to the sheet: ${reason}.` })
    }
  }

  // Saves something about the day, then loads the day again so everything on screen follows it. Resolves with
  // why it failed (shown where it was asked), or null once saved.
  const saveAndReload = async (save: (day: Day) => Promise<unknown>): Promise<string | null> => {
    if (state.status !== 'ready') return null
    const { day } = state
    try {
      await save(day)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return null
      }
      return err instanceof ApiError ? err.message : "Can't reach the server. Try again."
    }
    const next = await fetchDay(day.id)
    if (next.status === 'ready') setState(next)
    return null
  }

  // When the block starts (#73): every date on screen follows it.
  const setStartDate = (startsOn: string) => saveAndReload((day) => setProgramStart(day.program.id, startsOn))

  // A backdown row's top set (#66): the suggested weights follow it.
  const setTopSet = (dayExerciseId: number, topRowId: number | null, topSetNo: number | null) =>
    saveAndReload(() => setTopSetApi(dayExerciseId, topRowId, topSetNo))

  // An exercise's category (#97): the cards' order, the By lift tabs and backdowns follow it.
  const setCategory = (exerciseId: number, category: Category) => saveAndReload(() => setExerciseCategory(exerciseId, category))

  return {
    state,
    reload,
    showDay,
    navigating,
    saveRow,
    writeToSheet,
    setStartDate,
    setTopSet,
    setCategory,
    actionError,
    dismissActionError: () => setActionError(null),
  }
}
