import { type KeyboardEvent, type ReactNode, useId, useRef, useState } from 'react'
import type { Category, DayExercise } from '../api/types'
import { checklistOrder, groupByLift, tabToShow } from './liftGroups'

// How Today lays out a day's rows (#53): a checklist with the main lifts first, or one tab per lift.
// The choice is remembered on this device. Only the layout lives here; each row is drawn by renderRow.

type Layout = 'checklist' | 'by-lift'
const STORAGE_KEY = 'pl-app.today-layout'

// localStorage can throw (private browsing, storage full): the app then just doesn't remember.
function readLayout(): Layout {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'by-lift' ? 'by-lift' : 'checklist'
  } catch {
    return 'checklist'
  }
}

function useLayout(): [Layout, (layout: Layout) => void] {
  const [layout, setLayout] = useState(readLayout)
  const change = (next: Layout) => {
    setLayout(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // not remembered; the choice still applies until the app is closed
    }
  }
  return [layout, change]
}

type Props = { exercises: DayExercise[]; renderRow: (exercise: DayExercise) => ReactNode }

export function LiftLayout({ exercises, renderRow }: Props) {
  const [layout, setLayout] = useLayout()
  // The tab chosen last. Kept when stepping to another day; if that day doesn't have the lift,
  // its first tab is shown instead (without forgetting the choice).
  const [chosen, setChosen] = useState<Category | null>(null)
  const groups = groupByLift(exercises)
  const shown = tabToShow(groups, chosen)
  const id = useId()
  const tabRefs = useRef(new Map<Category, HTMLButtonElement>())

  // Arrow keys move between tabs (and wrap), Home/End go to the ends: the standard tabs pattern.
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = groups.findIndex((g) => g.category === shown)
    const last = groups.length - 1
    const next =
      e.key === 'ArrowRight' ? (i === last ? 0 : i + 1)
      : e.key === 'ArrowLeft' ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null
    if (next === null) return
    e.preventDefault()
    const category = groups[next].category
    setChosen(category)
    tabRefs.current.get(category)?.focus()
  }

  const shownGroup = groups.find((g) => g.category === shown)

  return (
    <>
      <div className="layout-toggle" role="group" aria-label="Show the day">
        <button type="button" aria-pressed={layout === 'checklist'} onClick={() => setLayout('checklist')}>
          Checklist
        </button>
        <button type="button" aria-pressed={layout === 'by-lift'} onClick={() => setLayout('by-lift')}>
          By lift
        </button>
      </div>

      {layout === 'checklist' ? (
        checklistOrder(exercises).map(renderRow)
      ) : (
        <>
          <div className="lift-tabs" role="tablist" aria-label="Lifts">
            {groups.map((g) => {
              const selected = g.category === shown
              return (
                <button
                  key={g.category}
                  ref={(el) => {
                    if (el) tabRefs.current.set(g.category, el)
                    else tabRefs.current.delete(g.category)
                  }}
                  type="button"
                  role="tab"
                  id={`${id}-tab-${g.category}`}
                  aria-selected={selected}
                  aria-controls={`${id}-panel`}
                  tabIndex={selected ? 0 : -1} // one tab stop for the whole list; arrows move inside it
                  className="lift-tabs__tab"
                  onClick={() => setChosen(g.category)}
                  onKeyDown={onTabKey}
                >
                  {g.label}
                </button>
              )
            })}
          </div>
          {shownGroup && (
            <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${shownGroup.category}`}>
              {shownGroup.exercises.map(renderRow)}
            </div>
          )}
        </>
      )}
    </>
  )
}
