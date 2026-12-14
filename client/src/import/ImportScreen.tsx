import { useState } from 'react'
import { ApiError } from '../api/client'
import { GOOGLE_SIGN_IN_URL } from '../auth/googleSignIn'
import { pickSpreadsheet } from './googlePicker'
import { getPickerConfig, getSpreadsheet, NEEDS_GOOGLE_STATUS, type SpreadsheetInfo } from './importApi'
import './import.css'

type ImportState =
  | { status: 'idle' }
  | { status: 'busy'; message: string }
  | { status: 'chosen'; sheet: SpreadsheetInfo; tabId: number }
  | { status: 'error'; message: string; needsGoogle: boolean }

type Props = {
  onBack: () => void
  onUnauthorized: () => void // 401: the app session expired
}

// Step 1 of importing (#44): choose the spreadsheet, then the tab (one tab = one training block).
// It opens on the newest block; the preview and saving come next.
export function ImportScreen({ onBack, onUnauthorized }: Props) {
  const [state, setState] = useState<ImportState>({ status: 'idle' })

  async function chooseSpreadsheet() {
    const before = state
    try {
      setState({ status: 'busy', message: 'Opening Google Drive…' })
      const file = await pickSpreadsheet(await getPickerConfig())
      if (!file) return setState(before) // cancelled: back to where we were

      setState({ status: 'busy', message: `Reading “${file.name}”…` })
      const sheet = await getSpreadsheet(file.id)
      setState({ status: 'chosen', sheet, tabId: sheet.defaultTabId })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      setState({
        status: 'error',
        message: err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.',
        needsGoogle: err instanceof ApiError && err.status === NEEDS_GOOGLE_STATUS,
      })
    }
  }

  return (
    <main className="import">
      <button type="button" className="link-button import__back" onClick={onBack}>
        ‹ Today
      </button>
      <h1>Import program</h1>
      <p className="import__intro">
        Choose the Google Sheets spreadsheet your program is in. Each tab is one training block.
      </p>

      {state.status === 'idle' && (
        <button type="button" className="button import__primary" onClick={chooseSpreadsheet}>
          Choose spreadsheet
        </button>
      )}

      {state.status === 'busy' && (
        <p className="import__status" role="status" aria-busy="true">
          {state.message}
        </p>
      )}

      {state.status === 'error' && (
        <div className="import__error" role="alert">
          <p>{state.message}</p>
          {state.needsGoogle ? (
            <a className="button import__primary" href={GOOGLE_SIGN_IN_URL}>
              Sign in with Google
            </a>
          ) : (
            <button type="button" className="button import__primary" onClick={chooseSpreadsheet}>
              Try again
            </button>
          )}
        </div>
      )}

      {state.status === 'chosen' && (
        <section className="import__chosen" aria-label="Chosen spreadsheet">
          <p className="import__label">Spreadsheet</p>
          <p className="import__sheet-name">{state.sheet.title}</p>

          <label className="import__label" htmlFor="import-tab">
            Block (tab)
          </label>
          {/* A native select: on a phone it opens the system's own list, which copes with many tabs */}
          <select
            id="import-tab"
            className="import__select"
            value={state.tabId}
            onChange={(e) => setState({ ...state, tabId: Number(e.target.value) })}
          >
            {state.sheet.tabs.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.title}
                {tab.id === state.sheet.defaultTabId ? ' (newest)' : ''}
              </option>
            ))}
          </select>

          <button type="button" className="link-button import__change" onClick={chooseSpreadsheet}>
            Choose a different spreadsheet
          </button>
        </section>
      )}
    </main>
  )
}
