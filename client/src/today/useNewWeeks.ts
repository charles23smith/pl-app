import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { addNewWeeks, checkNewWeeks, type NewWeeksCheck } from '../api/newWeeks'
import type { BlockCalendar } from '../api/types'
import { dismiss, isDismissed, recentCheck, rememberCheck, weeksName } from './newWeeks'

// The coach's new weeks in the block's tab (#108): checked in the background when Today opens (at most once
// an hour per block, never holding Today up; a failed check shows nothing), or by hand, and added in one tap.

// localStorage itself can throw when touched (blocked storage): every use goes through these.
const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
}

// What the banner and the "Check the sheet" link are doing
export type NewWeeksPhase =
  | { kind: 'idle' }
  | { kind: 'checking' } // checking by hand
  | { kind: 'none-yet' } // a check by hand found nothing new
  | { kind: 'adding' }
  | { kind: 'added'; name: string } // "Week 5 added"
  | { kind: 'error'; message: string; during: 'check' | 'add' }

export type NewWeeks = {
  check: NewWeeksCheck | null // the latest answer; null: not checked yet, or the check failed
  hidden: boolean // Not now: hidden until a check finds something different
  phase: NewWeeksPhase
  focusRequest: number // goes up when a check by hand finds something: the banner takes focus
  checkNow: () => void
  add: () => void
  notNow: () => void
  done: () => void // closes "Week 5 added" or an error
}

// program: the block of the day on screen (null while Today isn't showing a day). onAdded: refresh the day,
// so › reaches the new weeks.
export function useNewWeeks(program: BlockCalendar | null, onAdded: () => void): NewWeeks {
  const programId = program?.fromSheet ? program.id : null
  // Each kept with the block it's about, so another block's answer is never shown
  const [found, setFound] = useState<{ programId: number; check: NewWeeksCheck } | null>(null)
  const [phase, setPhase] = useState<{ programId: number | null; phase: NewWeeksPhase }>({ programId: null, phase: { kind: 'idle' } })
  const [focusRequest, setFocusRequest] = useState(0)
  const [, setHiddenTick] = useState(0) // Not now is stored; this redraws

  useEffect(() => {
    if (programId === null) return
    const controller = new AbortController()
    void lastHourOrFresh(programId, controller.signal).then((check) => {
      if (check && !controller.signal.aborted) setFound({ programId, check })
    })
    return () => controller.abort()
  }, [programId])

  const check = found && found.programId === programId ? found.check : null
  const current = phase.programId === programId ? phase.phase : { kind: 'idle' as const }
  const setNow = (next: NewWeeksPhase) => setPhase({ programId, phase: next })

  const checkNow = () => {
    if (programId === null) return
    setNow({ kind: 'checking' })
    checkNewWeeks(programId).then(
      (fresh) => {
        rememberCheck(storage, programId, fresh, Date.now(), true)
        setFound({ programId, check: fresh })
        setNow(fresh.status === 'none' ? { kind: 'none-yet' } : { kind: 'idle' })
        if (fresh.status !== 'none') setFocusRequest((n) => n + 1)
      },
      (err: unknown) => setNow({ kind: 'error', during: 'check', message: `Couldn't check the sheet: ${messageOf(err)}` }),
    )
  }

  const add = () => {
    if (programId === null) return
    setNow({ kind: 'adding' })
    addNewWeeks(programId).then(
      (added) => {
        const none: NewWeeksCheck = { status: 'none' }
        rememberCheck(storage, programId, none, Date.now())
        setFound({ programId, check: none })
        setNow({ kind: 'added', name: weeksName(added.weeks) })
        onAdded()
      },
      (err: unknown) => {
        setNow({ kind: 'error', during: 'add', message: `Couldn't add them: ${messageOf(err)}` })
        // 409: the tab changed since the check (nothing new any more, or it no longer lines up): look again
        if (err instanceof ApiError && err.status === 409) {
          void checkNewWeeks(programId).then(
            (fresh) => {
              rememberCheck(storage, programId, fresh, Date.now())
              setFound({ programId, check: fresh })
            },
            () => {},
          )
        }
      },
    )
  }

  const notNow = () => {
    if (programId === null || !check) return
    dismiss(storage, programId, check, Date.now())
    setHiddenTick((n) => n + 1)
  }

  return {
    check,
    hidden: programId !== null && check !== null && isDismissed(storage, programId, check),
    phase: current,
    focusRequest,
    checkNow,
    add,
    notNow,
    done: () => setNow({ kind: 'idle' }),
  }
}

// The answer from the last hour if there is one, else the tab read now. A failure is null: nothing shown.
async function lastHourOrFresh(programId: number, signal: AbortSignal): Promise<NewWeeksCheck | null> {
  const recent = recentCheck(storage, programId, Date.now())
  if (recent) return recent
  try {
    const fresh = await checkNewWeeks(programId, signal)
    rememberCheck(storage, programId, fresh, Date.now())
    return fresh
  } catch {
    return null // offline, Google down, the tab gone: tried again next time Today opens
  }
}

function messageOf(err: unknown): string {
  return err instanceof ApiError ? err.message : "can't reach the server. Check your connection."
}
