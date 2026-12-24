import { apiFetch } from '../api/client'
import type { Category } from '../api/types'
import { localToday } from '../dates'
import type { PickerConfig } from './googlePicker'

export type SpreadsheetTab = { id: number; title: string }
export type SpreadsheetInfo = {
  id: string
  title: string
  tabs: SpreadsheetTab[] // in tab-bar order, left to right
  defaultTabId: number // the newest block (the first tab)
}

// The server answers 403 when the account has no usable Google access (made with email + password,
// or the user removed the app's access): the fix is signing in with Google, not trying again.
export const NEEDS_GOOGLE_STATUS = 403

export async function getPickerConfig(): Promise<PickerConfig> {
  return (await apiFetch<PickerConfig>('/sheets/picker'))!
}

// The spreadsheet of the latest imported block (#71), or null when nothing was imported from a sheet yet.
// 410: the app can't open it any more (deleted, or access removed).
export async function getLatestSpreadsheet(): Promise<SpreadsheetInfo | null> {
  return apiFetch<SpreadsheetInfo>('/sheets/latest')
}

export async function getSpreadsheet(id: string): Promise<SpreadsheetInfo> {
  return (await apiFetch<SpreadsheetInfo>(`/sheets/${encodeURIComponent(id)}`))!
}

// The chosen block, parsed (mirrors server/src/domain/parseProgram.ts and server/src/sheets/preview.ts).
export type PreviewSet = {
  setNo: number
  prescription: string
  repsMin: number
  repsMax: number
  rpeMin: number | null
  rpeMax: number | null
  done: boolean
  weight: number | null
  weightText: string | null // this set's part of a Weight cell that isn't numbers (#84)
  rpe: number | null
  cell: string
}
// weightText: a Weight cell that isn't numbers but can be each set's weight (#84): an accessory's weight,
// a main lift's note.
export type PreviewExerciseRow = {
  name: string
  note: string | null
  comments: string[]
  loggedText: string[]
  weightText: string | null
  sets: PreviewSet[]
}
export type PreviewDay = { day: number; name: string; note: string | null; exercises: PreviewExerciseRow[] }
// listed: false = a weekday the sheet skips, counted as a rest day (#69)
export type PreviewRestDay = { position: number; name: string; note: string | null; listed: boolean }
export type PreviewWeek = { week: number; label: string; cell: string; days: PreviewDay[]; restDays: PreviewRestDay[] }
// textWeightFor: the exercise whose Weight cell this is, when its text can be the weight (#84). Not a problem
// once that exercise is an accessory.
export type SheetProblem = { cell: string; where: string; message: string; textWeightFor?: string }
export type PreviewExercise = { name: string; category: Category | null; matched: string | null; saved: boolean }
export type ProgramPreview = {
  spreadsheet: { id: string; title: string }
  tab: { id: number; title: string }
  previousImport: { importedAt: string } | null // this block was imported before
  weeks: PreviewWeek[]
  skipped: { label: string; cell: string }[]
  problems: SheetProblem[]
  exercises: PreviewExercise[]
  // When the block starts (#73): Week 1's first weekday (null: the days don't name weekdays, so no dates),
  // and the start date suggested for the phone's date.
  calendar: { startWeekday: string | null; startsOn: string | null }
}

export type ImportResult = { programId: number; weeks: number; days: number; exercises: number; sets: number; doneSets: number }

// Saves the block as a new program. The server reads the sheet again; only the choice is sent: when Week 1
// starts (null: the block can't have dates). Categories are the saved or guessed ones (#97).
export async function importBlock(spreadsheetId: string, tabId: number, startsOn: string | null): Promise<ImportResult> {
  return (await apiFetch<ImportResult>(`/sheets/${encodeURIComponent(spreadsheetId)}/tabs/${tabId}/import`, {
    method: 'POST',
    body: JSON.stringify(startsOn === null ? {} : { startsOn }),
  }))!
}

export async function getPreview(spreadsheetId: string, tabId: number): Promise<ProgramPreview> {
  // The phone's date decides the suggested start date.
  return (await apiFetch<ProgramPreview>(`/sheets/${encodeURIComponent(spreadsheetId)}/tabs/${tabId}/preview?today=${localToday()}`))!
}
