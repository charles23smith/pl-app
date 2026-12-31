import { apiFetch } from './client'

// The coach's new weeks in the block's tab (#108).

export type WeekName = { week: number; label: string }
export type NewWeeksProblem = { cell: string; where: string; message: string }
// none: the tab has nothing new · changed: the weeks already in the app don't line up with the tab any more
// new: weeks to add; days / exercises are what they hold, problems the rows that can't be read (not added)
export type NewWeeksCheck =
  | { status: 'none' }
  | { status: 'changed' }
  | { status: 'new'; weeks: WeekName[]; days: number; exercises: number; problems: NewWeeksProblem[] }

// Reads the block's tab and says what's new. Saves nothing.
export async function checkNewWeeks(programId: number, signal?: AbortSignal): Promise<NewWeeksCheck> {
  return (await apiFetch<NewWeeksCheck>(`/programs/${programId}/new-weeks`, { signal }))!
}

// Adds them to the block. 409: nothing new any more, or the tab no longer lines up.
export async function addNewWeeks(programId: number): Promise<{ weeks: WeekName[] }> {
  return (await apiFetch<{ weeks: WeekName[] }>(`/programs/${programId}/new-weeks`, { method: 'POST' }))!
}
