import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { GOOGLE_SIGN_IN_URL } from '../auth/googleSignIn'
import { isIos, PRIVACY_URL } from '../onboarding/onboarding'
import { TemplateHelp } from '../onboarding/TemplateHelp'
import { pickSpreadsheet } from './googlePicker'
import {
  getLatestSpreadsheet,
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
  | { status: 'idle'; notice: string | null } // notice: why the remembered spreadsheet isn't shown (#71)
  | { status: 'busy'; message: string }
  | ({ status: 'chosen' } & Chosen)
  | ({ status: 'preview'; preview: ProgramPreview; startsOn: string } & Chosen)
  // unreadable: the server couldn't read a program in the sheet (422), so the template is offered (#81)
  // pick: offer Google's picker too (finding the remembered spreadsheet failed, #71)
  | { status: 'error'; message: string; needsGoogle: boolean; unreadable: boolean; retry: () => void; back: Chosen | null; pick?: boolean }

type Props = {
  onBack: () => void
  onImported: () => void // saved: show Today
  onUnauthorized: () => void // 401: the app session expired
}

// On the iPhone Google's picker may not open at all (#71): said under "Choose a different spreadsheet".
const IOS = isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)

// Importing (#44): choose the spreadsheet → choose the block (tab, newest first) → preview → import.
// It opens on the spreadsheet of the latest imported block (#71), so re-importing or importing the next
// block needs no picker: Google's picker fails on the iPhone. The picker is for a different spreadsheet.
export function ImportScreen({ onBack, onImported, onUnauthorized }: Props) {
  const [state, setState] = useState<ImportState>({ status: 'busy', message: 'Opening your spreadsheet…' })

  function fail(err: unknown, retry: () => void, back: Chosen | null, pick = false) {
    if (err instanceof ApiError && err.status === 401) return onUnauthorized()
    setState({
      status: 'error',
      message: err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.',
      needsGoogle: err instanceof ApiError && err.status === NEEDS_GOOGLE_STATUS,
      unreadable: err instanceof ApiError && err.status === 422,
      retry,
      back,
      pick,
    })
  }

  // The remembered spreadsheet: its tabs straight away. None yet → "Choose spreadsheet"; gone (410) → say
  // so above it.
  async function openLatest() {
    try {
      setState({ status: 'busy', message: 'Opening your spreadsheet…' })
      const sheet = await getLatestSpreadsheet()
      setState(sheet ? { status: 'chosen', sheet, tabId: sheet.defaultTabId } : { status: 'idle', notice: null })
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) return setState({ status: 'idle', notice: err.message })
      fail(err, openLatest, null, true)
    }
  }
  useEffect(() => {
    void openLatest()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the screen opens
  }, [])

  async function chooseSpreadsheet() {
    const before = state
    const back = before.status === 'chosen' ? { sheet: before.sheet, tabId: before.tabId } : null // the tabs, if they were up
    try {
      setState({ status: 'busy', message: 'Opening Google Drive…' })
      const file = await pickSpreadsheet(await getPickerConfig())
      if (!file) return setState(before) // cancelled: back to where we were

      setState({ status: 'busy', message: `Reading “${file.name}”…` })
      const sheet = await getSpreadsheet(file.id)
      setState({ status: 'chosen', sheet, tabId: sheet.defaultTabId })
    } catch (err) {
      fail(err, chooseSpreadsheet, back)
    }
  }

  async function previewBlock({ sheet, tabId }: Chosen) {
    const tab = sheet.tabs.find((t) => t.id === tabId)
    try {
      setState({ status: 'busy', message: `Reading “${tab?.title ?? 'the block'}”…` })
      const preview = await getPreview(sheet.id, tabId)
      setState({ status: 'preview', sheet, tabId, preview, startsOn: preview.calendar.startsOn ?? '' })
    } catch (err) {
      fail(err, () => previewBlock({ sheet, tabId }), { sheet, tabId })
    }
  }

  async function save(current: Extract<ImportState, { status: 'preview' }>) {
    const { sheet, tabId, preview, startsOn } = current
    try {
      setState({ status: 'busy', message: `Importing “${preview.tab.title}”…` })
      await importBlock(sheet.id, tabId, preview.calendar.startWeekday ? startsOn : null)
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
          : state.status === 'chosen'
            ? 'Each tab is one training block: choose the one to import.'
            : 'Choose the Google Sheets spreadsheet your program is in. Each tab is one training block.'}
      </p>

      {state.status === 'idle' && (
        <>
          {state.notice && (
            <p className="import__notice" role="status">
              {state.notice}
            </p>
          )}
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
          {state.pick && (
            <button type="button" className="link-button import__change" onClick={chooseSpreadsheet}>
              Choose a spreadsheet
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
          {IOS && (
            <p className="import__hint">
              On iPhone, Google’s file picker may not open. A new spreadsheet can be chosen once from a computer; after
              that it opens here.
            </p>
          )}
        </section>
      )}

      {state.status === 'preview' && (
        <ImportPreview
          preview={state.preview}
          startsOn={state.startsOn}
          onStartsOnChange={(startsOn) => setState({ ...state, startsOn })}
          onImport={() => save(state)}
        />
      )}
    </main>
  )
}
