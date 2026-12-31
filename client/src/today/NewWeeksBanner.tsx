import { useEffect, useRef } from 'react'
import { newWeeksSummary, weeksName } from './newWeeks'
import type { NewWeeks } from './useNewWeeks'
import './new-weeks.css'

// The coach's new weeks (#108): "Week 5 is in the sheet" with Add it, or the sheet no longer lining up with
// the block (then the full import), or "Week 5 added". At the top of Today.
export function NewWeeksBanner({ newWeeks, onImport }: { newWeeks: NewWeeks; onImport: () => void }) {
  const { check, hidden, phase, focusRequest } = newWeeks
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focusRequest > 0) ref.current?.focus() // found by "Check the sheet" at the bottom: brought into view
  }, [focusRequest])

  if (phase.kind === 'added') {
    return (
      <section className="new-weeks new-weeks--added" role="status" aria-label="New weeks">
        <p className="new-weeks__title">{phase.name} added</p>
        <button type="button" className="link-button" onClick={newWeeks.done}>
          OK
        </button>
      </section>
    )
  }
  if (!check || check.status === 'none' || hidden) return null

  const failed = phase.kind === 'error' && phase.during === 'add' && (
    <p className="new-weeks__error" role="alert">
      {phase.message}
    </p>
  )

  if (check.status === 'changed') {
    return (
      <section ref={ref} tabIndex={-1} className="new-weeks" aria-labelledby="new-weeks-title">
        <p id="new-weeks-title" className="new-weeks__title">
          The sheet changed in a way the app can't follow
        </p>
        <p className="new-weeks__body">
          A week already in the app was removed, moved or renamed, so new weeks can't be added on their own. Importing the block again brings in the whole tab.
        </p>
        {failed}
        <div className="new-weeks__actions">
          <button type="button" className="button" onClick={onImport}>
            Import the block again
          </button>
          <button type="button" className="link-button" onClick={newWeeks.notNow}>
            Not now
          </button>
        </div>
      </section>
    )
  }

  const name = weeksName(check.weeks)
  const adding = phase.kind === 'adding'
  const problems = check.problems
  return (
    <section ref={ref} tabIndex={-1} className="new-weeks" aria-labelledby="new-weeks-title" aria-busy={adding}>
      <p id="new-weeks-title" className="new-weeks__title">
        {name} {check.weeks.length === 1 ? 'is' : 'are'} in the sheet
      </p>
      <p className="new-weeks__body">{newWeeksSummary(check)}</p>
      {problems.length > 0 && (
        <div className="new-weeks__problems">
          <p>
            {problems.length === 1 ? "1 row can't be read and won't be added:" : `${problems.length} rows can't be read and won't be added:`}
          </p>
          <ul>
            {problems.map((p) => (
              <li key={p.cell}>
                <span className="new-weeks__where">
                  {p.where} ({p.cell})
                </span>{' '}
                {p.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {failed}
      <div className="new-weeks__actions">
        <button type="button" className="button" onClick={newWeeks.add} disabled={adding}>
          {adding ? 'Adding…' : problems.length > 0 ? 'Add anyway' : check.weeks.length === 1 ? 'Add it' : 'Add them'}
        </button>
        <button type="button" className="link-button" onClick={newWeeks.notNow} disabled={adding}>
          Not now
        </button>
      </div>
    </section>
  )
}

// At the bottom of Today on the block's last week: check the tab now, without waiting for the hourly check.
export function CheckForNewWeeks({ newWeeks }: { newWeeks: NewWeeks }) {
  const { phase } = newWeeks
  return (
    <div className="new-weeks-check">
      <button type="button" className="link-button" onClick={newWeeks.checkNow} disabled={phase.kind === 'checking'}>
        {phase.kind === 'checking' ? 'Checking the sheet…' : 'Check the sheet for new weeks'}
      </button>
      <p className="new-weeks-check__result" role="status">
        {phase.kind === 'none-yet' ? 'No new weeks yet.' : phase.kind === 'error' && phase.during === 'check' ? phase.message : ''}
      </p>
    </div>
  )
}
