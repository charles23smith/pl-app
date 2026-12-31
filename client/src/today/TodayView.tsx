import { Fragment, type MouseEvent, type ReactNode } from 'react'
import type { Day, DayExercise } from '../api/types'
import { formatDate } from '../dates'
import { TemplateHelp } from '../onboarding/TemplateHelp'
import { backdownView } from './backdown'
import { formatRowLogged, formatRowTarget, rowProgress } from './format'
import { LiftLayout } from './LiftLayout'
import { CheckForNewWeeks, NewWeeksBanner } from './NewWeeksBanner'
import { StartDate } from './StartDate'
import type { NewWeeks } from './useNewWeeks'
import type { DayTarget, TodayState } from './useToday'
import './today.css'

type Props = {
  state: TodayState
  onRetry: () => void
  onImport: () => void
  onSelectRow: (dayExerciseId: number) => void // tap a row → open the logging sheet
  onChangeTopSet: (dayExerciseId: number) => void // "Change top set" on a backdown (#66) → the sheet, at its top set
  onWriteToSheet: (dayExerciseId: number) => void // "Write to sheet": try the coach's sheet again
  onShowDay: (target: DayTarget) => void // step to another day
  navigating: boolean // a step to another day is on its way
  actionError: string | null
  onDismissActionError: () => void
  today: string // the phone's date, "2026-12-15": that day is marked Today
  onSetStartDate: (startsOn: string) => Promise<string | null> // resolves with why it failed, or null
  newWeeks: NewWeeks // the coach's new weeks in the block's tab (#108)
}

type DayActions = Pick<
  Props,
  | 'onSelectRow'
  | 'onChangeTopSet'
  | 'onWriteToSheet'
  | 'onShowDay'
  | 'navigating'
  | 'actionError'
  | 'onDismissActionError'
  | 'today'
  | 'onSetStartDate'
  | 'newWeeks'
  | 'onImport'
>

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
            <>
              <button type="button" className="button" onClick={onImport}>
                Import program
              </button>
              <TemplateHelp lead="No program in a sheet yet?" />
            </>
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
      return <DayView day={state.day} onImport={onImport} {...actions} />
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

function DayView({
  day,
  onSelectRow,
  onChangeTopSet,
  onWriteToSheet,
  onShowDay,
  navigating,
  actionError,
  onDismissActionError,
  today,
  onSetStartDate,
  newWeeks,
  onImport,
}: { day: Day } & DayActions) {
  const allSets = day.exercises.flatMap((e) => e.sets)
  const done = allSets.filter((s) => s.completed).length
  const isToday = day.id === day.todayId

  return (
    <main className="today">
      <header className="today-header" aria-busy={navigating}>
        <nav className="day-nav" aria-label="Days">
          <DayArrow label="Previous day" symbol="‹" dayId={day.previousDayId} onShowDay={onShowDay} />
          {/* Announced when it changes, so a screen reader hears which day it moved to */}
          <div className="day-nav__title" aria-live="polite">
            <p className="today-eyebrow">{dayMarker(day, today)}</p>
            <h1>{day.name}</h1>
          </div>
          <DayArrow label="Next day" symbol="›" dayId={day.nextDayId} onShowDay={onShowDay} />
        </nav>
        {day.todayId !== null && !isToday && (
          <button type="button" className="link-button day-nav__today" onClick={() => onShowDay('today')}>
            Back to today
          </button>
        )}
        {isToday && <TodayCalendar day={day} onShowDay={onShowDay} />}
        {day.note && <p className="today-note">{day.note}</p>}
        {!day.rest && (
          <p className="today-progress">
            {done} of {allSets.length} sets done
          </p>
        )}
      </header>
      {actionError && (
        <div className="save-error" role="alert">
          <p>{actionError}</p>
          <button type="button" className="link-button" onClick={onDismissActionError}>
            Dismiss
          </button>
        </div>
      )}
      <NewWeeksBanner newWeeks={newWeeks} onImport={onImport} />
      {day.program.startsOn === null && <StartDate program={day.program} today={today} onSave={onSetStartDate} />}
      {day.rest ? (
        <section className="rest-day" aria-label="Rest day">
          <p className="rest-day__title">Rest day</p>
          <p className="rest-day__body">Nothing to log.</p>
        </section>
      ) : (
        <LiftLayout
          exercises={day.exercises}
          renderRow={(exercise) => (
            <ExerciseCard
              key={exercise.dayExerciseId}
              exercise={exercise}
              dayRows={day.exercises}
              onSelectRow={onSelectRow}
              onChangeTopSet={onChangeTopSet}
              onWriteToSheet={onWriteToSheet}
            />
          )}
        />
      )}
      {day.program.startsOn !== null && <StartDate program={day.program} today={today} onSave={onSetStartDate} />}
      {/* On the block's last week: the coach may have added the next one (#108) */}
      {day.program.fromSheet && day.week === day.program.weeks && <CheckForNewWeeks newWeeks={newWeeks} />}
    </main>
  )
}

// Why Today shows this day, when it isn't simply today's date (#72), and the sessions earlier this week that
// still need logging, each a link to that day.
function TodayCalendar({ day, onShowDay }: { day: Day; onShowDay: (target: DayTarget) => void }) {
  const note =
    day.todayStatus === 'before' && day.program.startsOn
      ? `Starts ${formatDate(day.program.startsOn)}`
      : day.todayStatus === 'finished'
        ? 'Block finished'
        : day.todayStatus === 'gap'
          ? 'Nothing in the sheet today: this is the next day.'
          : day.todayStatus === 'undated'
            ? "These days in the sheet aren't in weekday order, so Today shows the first session not yet logged."
            : null
  return (
    <>
      {note && <p className="today-calendar">{note}</p>}
      {day.missed.length > 0 && (
        <p className="today-missed">
          Not logged yet this week:{' '}
          {day.missed.map((m, i) => (
            <Fragment key={m.id}>
              {i > 0 && ' '}
              <button type="button" className="link-button" onClick={() => onShowDay(m.id)}>
                {formatDate(m.date)}
              </button>
            </Fragment>
          ))}
        </p>
      )}
    </>
  )
}

// Where the day is in the block (#73): "Week 3 · Day 5 · Wed 16 Dec", or "· Today" on today's date, counted
// from the start date (Week 1 · Day 1) in 7-day weeks. A dated day before the start: "Before Week 1 · …".
// No date (no start date yet, or a day that can't be dated): the sheet's week and the day's place in it.
function dayMarker(day: Day, today: string): string {
  if (day.date === null) return `Week ${day.week} · Day ${day.dayOfWeek}`
  const date = day.date === today ? 'Today' : formatDate(day.date)
  return day.place ? `Week ${day.place.week} · Day ${day.place.day} · ${date}` : `Before Week 1 · ${date}`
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

// One card = one row of the coach's sheet (#55): the prescription as written, and one tap target to log it.
// Tapping anywhere on the card logs it too (#78). The row stays the card's only button for keyboards and
// screen readers; the card's click is a bigger target for fingers. Not an overlay over the card, so its
// text can still be selected.
function ExerciseCard({
  exercise,
  dayRows,
  onSelectRow,
  onChangeTopSet,
  onWriteToSheet,
}: {
  exercise: DayExercise
  dayRows: DayExercise[]
  onSelectRow: (dayExerciseId: number) => void
  onChangeTopSet: (dayExerciseId: number) => void
  onWriteToSheet: (dayExerciseId: number) => void
}) {
  const openFromCard = (e: MouseEvent<HTMLElement>) => {
    // A button in the card ("Change top set", "Write to sheet", the row itself) does its own thing
    if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) return
    if (window.getSelection()?.toString()) return // the tap ended a text selection
    onSelectRow(exercise.dayExerciseId)
  }

  return (
    <section className="exercise-card" aria-labelledby={`exercise-${exercise.dayExerciseId}`} onClick={openFromCard}>
      <div className="exercise-card__header">
        <h2 id={`exercise-${exercise.dayExerciseId}`}>{exercise.name}</h2>
        <span className={`chip chip--${exercise.category}`}>{exercise.category}</span>
      </div>
      {exercise.coachNote && <p className="exercise-card__coach-note">{exercise.coachNote}</p>}
      {/* Imported as an accessory for want of a guess (#97): the logging sheet opens on the choice */}
      {exercise.categoryUnsure && (
        <div className="exercise-card__check">
          <p>The name doesn’t say which lift.</p>
          <button type="button" className="link-button" onClick={() => onSelectRow(exercise.dayExerciseId)}>
            Check category
          </button>
        </div>
      )}
      {exercise.backdown && (
        <div className="exercise-card__backdown-row">
          <p className="exercise-card__backdown">{backdownView(exercise, dayRows)!.line}</p>
          {/* The guess can be wrong (a day with two squat rows above it), so changing it is one tap away */}
          <button type="button" className="link-button" onClick={() => onChangeTopSet(exercise.dayExerciseId)}>
            {exercise.backdown.topRowId === null ? 'Choose top set' : 'Change top set'}
          </button>
        </div>
      )}
      <div className="set-list">
        <RowButton exercise={exercise} onSelect={() => onSelectRow(exercise.dayExerciseId)} />
      </div>
      {exercise.sheet && <SheetStatus exercise={exercise} onWrite={() => onWriteToSheet(exercise.dayExerciseId)} />}
      {/* Notes are written in the logging sheet; the card shows them */}
      {(exercise.notes || exercise.loggedText) && (
        <div className="notes">
          {exercise.notes && <p className="notes__text">{exercise.notes}</p>}
          {exercise.loggedText && <p className="notes__logged">Logged in the sheet as: {exercise.loggedText}</p>}
        </div>
      )}
    </section>
  )
}

// Is this row in the coach's sheet (#56)? Every save writes it. A live region, so the result of a write is
// announced. "Write to sheet" tries again after a write that failed or was skipped.
function SheetStatus({ exercise, onWrite }: { exercise: DayExercise; onWrite: () => void }) {
  const sheet = exercise.sheet!
  const logged = exercise.sets.some((s) => s.completed) || exercise.notes !== null
  return (
    <div className="sheet-status" role="status">
      {sheet.writing ? (
        <p className="sheet-status__text">Writing to the sheet…</p>
      ) : sheet.pending ? (
        <>
          <p className="sheet-status__text sheet-status__text--pending">
            Not in the sheet yet.{sheet.message ? ` ${sheet.message}` : ''}
          </p>
          <button type="button" className="link-button" onClick={onWrite}>
            Write to sheet
          </button>
        </>
      ) : logged ? (
        <p className="sheet-status__text">
          <span aria-hidden="true">✓ </span>In the sheet
        </p>
      ) : null}
    </div>
  )
}

// The whole row is one <button>: a big tap target that also works with a keyboard and screen readers.
function RowButton({ exercise, onSelect }: { exercise: DayExercise; onSelect: () => void }) {
  const { done, total } = rowProgress(exercise.sets)
  const allDone = total > 0 && done === total
  const partly = done > 0 && !allDone
  const logged = formatRowLogged(exercise.sets)
  return (
    <button type="button" className={allDone ? 'set-row set-row--done' : 'set-row'} onClick={onSelect}>
      <span className={partly ? 'set-row__number set-row__number--partly' : 'set-row__number'} aria-hidden="true">
        {allDone ? '✓' : partly ? `${done}/${total}` : ''}
      </span>
      <span className="set-row__text">
        <span className="set-row__target">{formatRowTarget(exercise.sets)}</span>
        <span className="set-row__logged">{logged ?? (allDone ? 'Done' : 'Not logged')}</span>
      </span>
      {/* Status in words as well as colour/icon, for screen readers and colour-blind users */}
      <span className={done > 0 ? 'set-row__status' : 'set-row__status visually-hidden'}>
        {allDone ? 'Done' : partly ? `${done} of ${total} sets` : 'Not done'}
      </span>
    </button>
  )
}
