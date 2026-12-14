import type { ReactNode } from 'react'
import type { Day, DayExercise, WorkoutSet } from '../api/types'
import { formatLogged, formatTarget } from './format'
import type { DayTarget, TodayState } from './useToday'
import './today.css'

type Props = {
  state: TodayState
  onRetry: () => void
  onImport: () => void
  onSelectSet: (setId: number) => void // tap a set → open the logging sheet
  onShowDay: (target: DayTarget) => void // step to another day
  navigating: boolean // a step to another day is on its way
  actionError: string | null
  onDismissActionError: () => void
}

type DayActions = Pick<Props, 'onSelectSet' | 'onShowDay' | 'navigating' | 'actionError' | 'onDismissActionError'>

// Pure view: given a state, draws it. No fetching here, so every state is easy to preview and test.
export function TodayView({ state, onRetry, onImport, ...actions }: Props) {
  switch (state.status) {
    case 'loading':
      return (
        <p className="today-status" role="status" aria-busy="true">
          Loading today's workout…
        </p>
      )
    case 'logged-out':
      return <StatusMessage title="You're not logged in" body="Log in to see today's workout." />
    case 'no-program':
      return (
        <StatusMessage
          title="No program yet"
          body="Import your program from Google Sheets to get started."
          action={
            <button type="button" className="button" onClick={onImport}>
              Import program
            </button>
          }
        />
      )
    case 'complete':
      return (
        <StatusMessage
          title="Program complete"
          body="Every set in this block is logged. Import your next block when it's ready."
          action={
            <button type="button" className="button" onClick={() => actions.onShowDay('last')}>
              Look back at the last day
            </button>
          }
        />
      )
    case 'error':
      return (
        <StatusMessage
          title="Couldn't load today's workout"
          body={state.message}
          action={
            <button type="button" className="button" onClick={onRetry}>
              Try again
            </button>
          }
        />
      )
    case 'ready':
      return <DayView day={state.day} {...actions} />
  }
}

function StatusMessage({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="today-status" role="status">
      <h1>{title}</h1>
      <p>{body}</p>
      {action}
    </div>
  )
}

function DayView({ day, onSelectSet, onShowDay, navigating, actionError, onDismissActionError }: { day: Day } & DayActions) {
  const allSets = day.exercises.flatMap((e) => e.sets)
  const done = allSets.filter((s) => s.completed).length

  return (
    <main className="today">
      <header className="today-header" aria-busy={navigating}>
        <nav className="day-nav" aria-label="Days">
          <DayArrow label="Previous day" symbol="‹" dayId={day.previousDayId} onShowDay={onShowDay} />
          {/* Announced when it changes, so a screen reader hears which day it moved to */}
          <div className="day-nav__title" aria-live="polite">
            <p className="today-eyebrow">
              Week {day.week} · Day {day.day}
            </p>
            <h1>{day.name}</h1>
          </div>
          <DayArrow label="Next day" symbol="›" dayId={day.nextDayId} onShowDay={onShowDay} />
        </nav>
        {day.todayId !== null && day.id !== day.todayId && (
          <button type="button" className="link-button day-nav__today" onClick={() => onShowDay('today')}>
            Back to today
          </button>
        )}
        {day.note && <p className="today-note">{day.note}</p>}
        <p className="today-progress">
          {done} of {allSets.length} sets done
        </p>
      </header>
      {actionError && (
        <div className="save-error" role="alert">
          <p>{actionError}</p>
          <button type="button" className="link-button" onClick={onDismissActionError}>
            Dismiss
          </button>
        </div>
      )}
      {day.exercises.map((exercise) => (
        <ExerciseCard key={exercise.dayExerciseId} exercise={exercise} onSelectSet={onSelectSet} />
      ))}
    </main>
  )
}

// At either end of the program the arrow stays focusable but does nothing (aria-disabled, not disabled),
// so keyboard focus isn't lost when you step onto the first or last day.
function DayArrow({ label, symbol, dayId, onShowDay }: { label: string; symbol: string; dayId: number | null; onShowDay: (target: DayTarget) => void }) {
  return (
    <button
      type="button"
      className="day-nav__arrow"
      aria-label={label}
      aria-disabled={dayId === null}
      onClick={() => dayId !== null && onShowDay(dayId)}
    >
      <span aria-hidden="true">{symbol}</span>
    </button>
  )
}

function ExerciseCard({ exercise, onSelectSet }: { exercise: DayExercise; onSelectSet: (setId: number) => void }) {
  return (
    <section className="exercise-card" aria-labelledby={`exercise-${exercise.dayExerciseId}`}>
      <div className="exercise-card__header">
        <h2 id={`exercise-${exercise.dayExerciseId}`}>{exercise.name}</h2>
        <span className={`chip chip--${exercise.category}`}>{exercise.category}</span>
      </div>
      {exercise.coachNote && <p className="exercise-card__coach-note">{exercise.coachNote}</p>}
      <ol className="set-list">
        {exercise.sets.map((set) => (
          <SetRow key={set.id} set={set} onSelect={() => onSelectSet(set.id)} />
        ))}
      </ol>
      {/* Notes are written in the set sheet; the card shows them */}
      {(exercise.notes || exercise.loggedText) && (
        <div className="notes">
          {exercise.notes && <p className="notes__text">{exercise.notes}</p>}
          {exercise.loggedText && <p className="notes__logged">Logged in the sheet as: {exercise.loggedText}</p>}
        </div>
      )}
    </section>
  )
}

// The whole row is one <button>: a big tap target that also works with a keyboard and screen readers.
function SetRow({ set, onSelect }: { set: WorkoutSet; onSelect: () => void }) {
  const logged = formatLogged(set)
  return (
    <li>
      <button type="button" className={set.completed ? 'set-row set-row--done' : 'set-row'} onClick={onSelect}>
        <span className="set-row__number" aria-hidden="true">
          {set.completed ? '✓' : set.setNo}
        </span>
        <span className="set-row__text">
          <span className="set-row__target">
            <span className="visually-hidden">Set {set.setNo}: </span>
            {formatTarget(set)}
          </span>
          <span className="set-row__logged">{logged ?? 'Not logged'}</span>
        </span>
        {/* Status in words as well as colour/icon, for screen readers and colour-blind users */}
        <span className={set.completed ? 'set-row__status' : 'set-row__status visually-hidden'}>
          {set.completed ? 'Done' : 'Not done'}
        </span>
      </button>
    </li>
  )
}
