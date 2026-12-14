import { apiFetch } from '../api/client'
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

export async function getSpreadsheet(id: string): Promise<SpreadsheetInfo> {
  return (await apiFetch<SpreadsheetInfo>(`/sheets/${encodeURIComponent(id)}`))!
}
