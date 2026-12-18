import { useState } from 'react'
import { ApiError } from '../api/client'
import type { Category } from '../api/types'
import { GOOGLE_SIGN_IN_URL } from '../auth/googleSignIn'
import { PRIVACY_URL } from '../onboarding/onboarding'
import { TemplateHelp } from '../onboarding/TemplateHelp'
import { pickSpreadsheet } from './googlePicker'
import {
  getPickerConfig,
  getPreview,
  getSpreadsheet,
  importBlock,
  NEEDS_GOOGLE_STATUS,
  type ProgramPreview,
  type SpreadsheetInfo,
} from './importApi'
import { ImportPreview } from './ImportPreview'
import './import.css'

type Chosen = { sheet: SpreadsheetInfo; tabId: number }

type ImportState =
  | { status: 'idle' }
  | { status: 'busy'; message: string }
  | ({ status: 'chosen' } & Chosen)
  | ({ status: 'preview'; preview: ProgramPreview; categories: Record<string, Category | null>; startsOn: string } & Chosen)
  // unreadable: the server couldn't read a program in the sheet (422), so the template is offered (#81)
  | { status: 'error'; message: string; needsGoogle: boolean; unreadable: boolean; retry: () => void; back: Chosen | null }

type Props = {
  onBack: () => void
  onImported: () => void // saved: show Today
  onUnauthorized: () => void // 401: the app session expired
}

// Importing (#44): choose the spreadsheet → choose the block (tab, newest first) → preview → import.
export function ImportScreen({ onBack, onImported, onUnauthorized }: Props) {
  const [state, setState] = useState<ImportState>({ status: 'idle' })

  function fail(err: unknown, retry: () => void, back: Chosen | null) {
    if (err instanceof ApiError && err.status === 401) return onUnauthorized()
    setState({
      status: 'error',
      message: err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.',
      needsGoogle: err instanceof ApiError && err.status === NEEDS_GOOGLE_STATUS,
      unreadable: err instanceof ApiError && err.status === 422,
      retry,
      back,
    })
  }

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
      fail(err, chooseSpreadsheet, null)
    }
  }

  async function previewBlock({ sheet, tabId }: Chosen) {
    const tab = sheet.tabs.find((t) => t.id === tabId)
    try {
      setState({ status: 'busy', message: `Reading “${tab?.title ?? 'the block'}”…` })
      const preview = await getPreview(sheet.id, tabId)
      // Start from the guesses; null (a competition lift that doesn't say which) has to be chosen.
      const categories = Object.fromEntries(preview.exercises.map((e) => [e.name, e.category]))
      setState({ status: 'preview', sheet, tabId, preview, categories, startsOn: preview.calendar.startsOn ?? '' })
    } catch (err) {
      fail(err, () => previewBlock({ sheet, tabId }), { sheet, tabId })
    }
  }

  async function save(current: Extract<ImportState, { status: 'preview' }>) {
    const { sheet, tabId, preview, categories, startsOn } = current
    // Every exercise has a category by now (the button is disabled until then).
    const chosen = Object.fromEntries(Object.entries(categories).filter((e): e is [string, Category] => e[1] !== null))
    try {
      setState({ status: 'busy', message: `Importing “${preview.tab.title}”…` })
      await importBlock(sheet.id, tabId, chosen, preview.calendar.startWeekday ? startsOn : null)
      onImported()
    } catch (err) {
      // "Back" returns to the block choice; Try again re-reads and saves with the same choices.
      fail(err, () => save(current), { sheet, tabId })
    }
  }

  return (
    <main className="import">
      {state.status === 'preview' ? (
        <button
          type="button"
          className="link-button import__back"
          onClick={() => setState({ status: 'chosen', sheet: state.sheet, tabId: state.tabId })}
        >
          ‹ Change block
        </button>
      ) : (
        <button type="button" className="link-button import__back" onClick={onBack}>
          ‹ Today
        </button>
      )}
      <h1>{state.status === 'preview' ? state.preview.tab.title : 'Import program'}</h1>
      <p className="import__intro">
        {state.status === 'preview'
          ? `From “${state.preview.spreadsheet.title}”. Nothing is saved yet: check it looks right.`
          : 'Choose the Google Sheets spreadsheet your program is in. Each tab is one training block.'}
      </p>

      {state.status === 'idle' && (
        <>
          <button type="button" className="button import__primary" onClick={chooseSpreadsheet}>
            Choose spreadsheet
          </button>
          <p className="import__privacy">
            pl-app only opens the spreadsheets you{' '}
            {/* The last word travels with the link, so on a narrow phone "Privacy" never sits alone (#88) */}
            <span className="import__keep">
              pick ·{' '}
              <a className="text-link" href={PRIVACY_URL}>
                Privacy
              </a>
            </span>
          </p>
        </>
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
            <button type="button" className="button import__primary" onClick={state.retry}>
              Try again
            </button>
          )}
          {state.back && (
            <button
              type="button"
              className="link-button import__change"
              onClick={() => state.back && setState({ status: 'chosen', ...state.back })}
            >
              Choose another block
            </button>
          )}
          {state.unreadable && <TemplateHelp lead="This layout isn't supported yet. Start from the template:" />}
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

          <button type="button" className="button import__primary import__next" onClick={() => previewBlock(state)}>
            Preview import
          </button>
          <button type="button" className="link-button import__change" onClick={chooseSpreadsheet}>
            Choose a different spreadsheet
          </button>
        </section>
      )}

      {state.status === 'preview' && (
        <ImportPreview
          preview={state.preview}
          categories={state.categories}
          onCategoryChange={(name, category) =>
            setState({ ...state, categories: { ...state.categories, [name]: category } })
          }
          startsOn={state.startsOn}
          onStartsOnChange={(startsOn) => setState({ ...state, startsOn })}
          onImport={() => save(state)}
        />
      )}
    </main>
  )
}
