import type { ReactNode } from 'react'
import type { Day, DayExercise, WorkoutSet } from '../api/types'
import { formatLogged, formatTarget } from './format'
import type { TodayState } from './useToday'
import './today.css'

// Pure view: given a state, draws it. No fetching here, so every state is easy to preview and test.
export function TodayView({ state, onRetry }: { state: TodayState; onRetry: () => void }) {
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
        <StatusMessage title="No program yet" body="Import your program from Google Sheets to get started." />
      )
    case 'complete':
      return (
        <StatusMessage
          title="Program complete"
          body="Every set in this block is logged. Import your next block when it's ready."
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
      return <DayView day={state.day} />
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

function DayView({ day }: { day: Day }) {
  const allSets = day.exercises.flatMap((e) => e.sets)
  const done = allSets.filter((s) => s.completed).length

  return (
    <main className="today">
      <header className="today-header">
        <p className="today-eyebrow">
          Week {day.week} · Day {day.day}
        </p>
        <h1>{day.name}</h1>
        <p className="today-progress">
          {done} of {allSets.length} sets done
        </p>
      </header>
      {day.exercises.map((exercise) => (
        <ExerciseCard key={exercise.dayExerciseId} exercise={exercise} />
      ))}
    </main>
  )
}

function ExerciseCard({ exercise }: { exercise: DayExercise }) {
  return (
    <section className="exercise-card" aria-labelledby={`exercise-${exercise.dayExerciseId}`}>
      <div className="exercise-card__header">
        <h2 id={`exercise-${exercise.dayExerciseId}`}>{exercise.name}</h2>
        <span className={`chip chip--${exercise.category}`}>{exercise.category}</span>
      </div>
      <ol className="set-list">
        {exercise.sets.map((set) => (
          <SetRow key={set.id} set={set} />
        ))}
      </ol>
    </section>
  )
}

function SetRow({ set }: { set: WorkoutSet }) {
  const logged = formatLogged(set)
  return (
    <li className={set.completed ? 'set-row set-row--done' : 'set-row'}>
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
    </li>
  )
}
