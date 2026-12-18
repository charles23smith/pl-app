import { WEIGHT_UNIT } from '../today/format'
import type { PreviewExerciseRow, PreviewWeek, ProgramPreview } from './importApi'
import { problemsToCheck } from './problems'

type Props = {
  preview: ProgramPreview
  startsOn: string // when Week 1 starts (#73), "2026-12-16"; starts as the suggestion
  onStartsOnChange: (startsOn: string) => void
  onImport: () => void
}

// The whole block as the app understood it, before anything is saved: what was skipped, which cells need
// checking, and every week, day and set. No category step (#97): each exercise keeps its saved category or
// gets the guessed one, and it's changed later from the exercise itself.
export function ImportPreview({ preview, startsOn, onStartsOnChange, onImport }: Props) {
  const summary = summarise(preview.weeks)
  const toCheck = preview.exercises.filter((e) => e.category === null).length // no guess: imported as an accessory
  // A block whose days name weekdays can have dates, and needs a start date: any day of the week (#73).
  const startWeekday = preview.calendar.startWeekday
  const startProblem = startWeekday !== null && startsOn === '' ? 'Choose the date Week 1 starts.' : null
  const blocked = startProblem !== null
  const problems = problemsToCheck(preview) // an accessory's weight in words isn't one (#84)

  return (
    <div className="preview">
      <section className="preview__card" aria-label="Summary">
        <p className="preview__headline">
          {count(summary.weeks, 'week')} · {count(summary.days, 'training day')} · {count(summary.sets, 'set')}
        </p>
        {summary.doneSets > 0 && <p>{count(summary.doneSets, 'set')} already logged in the sheet.</p>}
        {summary.addedRestDays > 0 && <p>Added {count(summary.addedRestDays, 'rest day')} for weekdays the sheet doesn't list.</p>}
        <p>
          {summary.next
            ? `Today will start at Week ${summary.next.week}, ${summary.next.name}.`
            : 'Every set is already logged.'}
        </p>
        {preview.previousImport && (
          <p className="preview__attention">
            You imported this block on {new Date(preview.previousImport.importedAt).toLocaleDateString()}. Importing
            it again starts a fresh copy from the sheet; sets logged only in the app stay with the old copy.
          </p>
        )}
        {startWeekday && (
          <div className="preview__start">
            <label htmlFor="preview-start" className="import__label">
              Week 1 starts on
            </label>
            <input
              id="preview-start"
              className="preview__start-input"
              type="date"
              value={startsOn}
              aria-describedby="preview-start-hint"
              aria-invalid={startProblem !== null}
              onChange={(e) => onStartsOnChange(e.target.value)}
            />
            <p id="preview-start-hint" className={startProblem ? 'preview__attention' : 'preview__muted'}>
              {startProblem ?? "Any day: it becomes Week 1 · Day 1. Every session stays on its weekday."}
            </p>
          </div>
        )}
        {preview.skipped.map((s) => (
          <p key={s.cell} className="preview__muted">
            Skipped “{s.label}” ({s.cell}): marked “Ignore this week”.
          </p>
        ))}
      </section>

      {problems.length > 0 && (
        <section className="preview__card preview__card--warning" aria-labelledby="preview-problems">
          <h2 id="preview-problems">Check {count(problems.length, 'cell')}</h2>
          <ul className="preview__problems">
            {problems.map((p) => (
              <li key={`${p.cell}-${p.message}`}>
                <span className="preview__cell">{p.cell}</span> <span className="preview__muted">{p.where}</span>
                <br />
                {p.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Categories aren't asked for (#97). Said once, so changing one later is easy to find */}
      <p className="preview__muted preview__categories">
        Each exercise’s category (squat, bench, deadlift or accessory) is guessed from its name. To change one, tap
        the exercise in Today and use its <strong>Category</strong> button.
        {toCheck > 0 && (
          <>
            {' '}
            {count(toCheck, 'exercise')} {toCheck === 1 ? 'doesn’t' : 'don’t'} say which lift, so {toCheck === 1 ? 'it’s' : 'they’re'} imported as{' '}
            {toCheck === 1 ? 'an accessory' : 'accessories'} for you to check.
          </>
        )}
      </p>

      <section aria-labelledby="preview-weeks">
        <h2 id="preview-weeks" className="preview__section-title">
          Weeks
        </h2>
        {preview.weeks.map((week) => (
          <WeekDetails key={week.week} week={week} open={week.week === summary.next?.week} />
        ))}
      </section>

      {/* Stays at the bottom of the screen while scrolling, so the main action is always in reach */}
      <div className="preview__footer">
        {startProblem && (
          <p className="preview__attention" id="import-blocked">
            {startProblem}
          </p>
        )}
        <button
          type="button"
          className="button import__primary"
          disabled={blocked}
          aria-describedby={blocked ? 'import-blocked' : undefined}
          onClick={onImport}
        >
          Import {count(summary.weeks, 'week')}
        </button>
      </div>
    </div>
  )
}

// A native <details>: tap to open or close, no JavaScript needed, and screen readers announce it.
function WeekDetails({ week, open }: { week: PreviewWeek; open: boolean }) {
  const sets = week.days.flatMap((d) => d.exercises.flatMap((e) => e.sets))
  const done = sets.filter((s) => s.done).length
  const status = done === 0 ? '' : done === sets.length ? ' · logged' : ' · partly logged'
  return (
    <details className="preview__week" open={open}>
      <summary>
        Week {week.week}
        <span className="preview__muted">
          {week.label !== `Week ${week.week}` ? ` (“${week.label}” in the sheet)` : ''} · {count(week.days.length, 'day')}
          {status}
        </span>
      </summary>
      {week.days.map((day) => (
        <div key={day.day} className="preview__day">
          <h3>
            Day {day.day} · {day.name}
          </h3>
          {day.note && <p className="preview__muted">{day.note}</p>}
          <ul>
            {day.exercises.map((e) => (
              <ExerciseLine key={e.name + e.sets[0]?.cell} exercise={e} />
            ))}
          </ul>
        </div>
      ))}
    </details>
  )
}

function ExerciseLine({ exercise }: { exercise: PreviewExerciseRow }) {
  // One prescription per sheet row (merged rows keep theirs): "1x1@10kg more than top · 1x4@5 · 2x4@-14%".
  // Sets from the same row share its cell.
  const prescriptions = exercise.sets
    .filter((s, i, all) => i === 0 || s.cell !== all[i - 1].cell)
    .map((s) => s.prescription)
  const doneSets = exercise.sets.filter((s) => s.done)
  const weights = doneSets.map((s) => s.weight).filter((w): w is number => w !== null)
  const texts = [...(exercise.weightText === null ? [] : [exercise.weightText]), ...exercise.loggedText] // as written (#84)
  const logged =
    doneSets.length === 0
      ? null
      : weights.length > 0
        ? `${weights.join(', ')} ${WEIGHT_UNIT}`
        : texts.length > 0
          ? texts.join('; ')
          : 'done'
  return (
    <li className="preview__line">
      <span className="preview__line-name">
        {exercise.name}
        {exercise.note && <span className="preview__muted"> ({exercise.note})</span>}
      </span>
      <span className="preview__muted">{prescriptions.join(' · ')}</span>
      {logged && <span className="preview__logged">✓ {logged}</span>}
    </li>
  )
}

function summarise(weeks: PreviewWeek[]) {
  const days = weeks.flatMap((w) => w.days.map((d) => ({ week: w.week, ...d })))
  const sets = days.flatMap((d) => d.exercises.flatMap((e) => e.sets))
  // Same rule the Today screen uses: the first day with a set that isn't done.
  const next = days.find((d) => d.exercises.some((e) => e.sets.some((s) => !s.done))) ?? null
  const addedRestDays = weeks.flatMap((w) => w.restDays).filter((r) => !r.listed).length
  return { weeks: weeks.length, days: days.length, sets: sets.length, doneSets: sets.filter((s) => s.done).length, next, addedRestDays }
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
