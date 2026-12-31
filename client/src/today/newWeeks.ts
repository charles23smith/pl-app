import type { NewWeeksCheck, WeekName } from '../api/newWeeks'

// Wording and memory for the new weeks banner (#108). Pure (storage is passed in), so it's unit tested.

// "Week 5", "Weeks 5–6"
export function weeksName(weeks: Pick<WeekName, 'week'>[]): string {
  const first = weeks[0].week
  const last = weeks[weeks.length - 1].week
  return first === last ? `Week ${first}` : `Weeks ${first}–${last}`
}

// "2 days, 9 exercises"
export function newWeeksSummary(check: { days: number; exercises: number }): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  return `${plural(check.days, 'day')}, ${plural(check.exercises, 'exercise')}`
}

// The tab is read at most once an hour per block: the last answer is kept on the phone for that long.
export const CHECK_EVERY_MS = 60 * 60 * 1000

type Stored = { checkedAt: number; check: NewWeeksCheck; dismissed: string | null }
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>
const keyOf = (programId: number) => `pl-app:new-weeks:${programId}`

function read(storage: Storage, programId: number): Stored | null {
  try {
    const stored = JSON.parse(storage.getItem(keyOf(programId)) ?? 'null') as Stored | null
    return stored && typeof stored.checkedAt === 'number' && stored.check ? stored : null
  } catch {
    return null // unreadable, or storage blocked (private browsing): check again
  }
}

function write(storage: Storage, programId: number, stored: Stored) {
  try {
    storage.setItem(keyOf(programId), JSON.stringify(stored))
  } catch {
    // storage blocked: the tab is just checked again next time
  }
}

// The answer from the last hour, or null: time to read the tab again.
export function recentCheck(storage: Storage, programId: number, now: number): NewWeeksCheck | null {
  const stored = read(storage, programId)
  return stored && now - stored.checkedAt < CHECK_EVERY_MS && now >= stored.checkedAt ? stored.check : null
}

// byHand: the athlete asked (Check the sheet for new weeks), so a banner hidden with Not now shows again.
export function rememberCheck(storage: Storage, programId: number, check: NewWeeksCheck, now: number, byHand = false) {
  write(storage, programId, { checkedAt: now, check, dismissed: byHand ? null : (read(storage, programId)?.dismissed ?? null) })
}

// What a check found, as one string: "Not now" hides the banner until a check finds something different.
export function signatureOf(check: NewWeeksCheck): string {
  if (check.status !== 'new') return check.status
  return JSON.stringify([check.weeks, check.days, check.exercises, check.problems.map((p) => p.cell)])
}

export function dismiss(storage: Storage, programId: number, check: NewWeeksCheck, now: number) {
  const stored = read(storage, programId)
  write(storage, programId, { checkedAt: stored?.checkedAt ?? now, check: stored?.check ?? check, dismissed: signatureOf(check) })
}

export function isDismissed(storage: Storage, programId: number, check: NewWeeksCheck): boolean {
  return read(storage, programId)?.dismissed === signatureOf(check)
}
