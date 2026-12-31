import { type ChangeEvent, type FormEvent, type RefObject, useEffect, useId, useRef, useState } from 'react'
import type { Category, DayExercise } from '../api/types'
import { backdownView, type BackdownView, topRowLabel } from './backdown'
import { formatRowTarget, rowProgress, WEIGHT_UNIT } from './format'
import { chipsWithLastWeek, lastWeekLine } from './lastWeek'
import { initialRowFields, isAsPrescribed, parseRowForm, prescribedRpe, type RowFields, type SetSave, switchMode } from './rowForm'
import { stepWeight, WEIGHT_STEP, weightValue } from './setForm'
import { useSwipeToClose } from './swipeToClose'
import { useRecentWeights } from './useRecentWeights'
import './set-sheet.css'

type Props = {
  exercise: DayExercise
  dayRows: DayExercise[] // every row of the day: a backdown's top set is one of them (#66)
  onSave: (sets: SetSave[], notes: string | null) => void // notes: trimmed (blank → null)
  onSetTopSet: (topRowId: number | null, topSetNo: number | null) => Promise<string | null> // why it failed, or null
  onSetCategory: (category: Category) => Promise<string | null> // why it failed, or null (#97)
  focusTopSet?: boolean // opened from the card's "Change top set": start at the top set picker
  onClose: () => void
}

// Bottom sheet for logging one row of the day (#55), the way the coach's sheet logs it: one weight for
// every set (or one per set), one reps and one RPE for the row, and the row's notes.
// Built on the native <dialog>: showModal() gives focus trapping, Esc-to-close and an inert background
// for free (better accessibility than a hand-made overlay).
export function RowSheet({ exercise, dayRows, onSave, onSetTopSet, onSetCategory, focusTopSet = false, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useSwipeToClose(dialogRef) // a swipe down closes it, like Cancel (#100)
  const { sets } = exercise
  const [fields, setFields] = useState(() => initialRowFields(sets))
  const [notes, setNotes] = useState(exercise.notes ?? '')
  const notesId = useId()
  const [error, setError] = useState<string | null>(null)
  const { done, total } = rowProgress(sets)
  const prescribed = prescribedRpe(sets) // "8", "7-8", or null: no "As prescribed" button (#63)
  const allowText = exercise.category === 'accessory' // an accessory's weight can be text, "stack 12" (#84)
  const asPrescribed = isAsPrescribed(fields.rpe, sets)

  const topSetRef = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    dialogRef.current?.showModal()
    // From "Change top set": open the list straight away where the browser allows it (Chrome); elsewhere
    // (iOS Safari) the picker is focused and one tap away. After showModal, which sets its own focus.
    if (focusTopSet && topSetRef.current) {
      topSetRef.current.focus()
      try {
        topSetRef.current.showPicker()
      } catch {
        // not supported, or no user gesture: focused is enough
      }
    }
  }, [focusTopSet])

  const change = (next: Partial<RowFields>) => {
    setFields((f) => ({ ...f, ...next }))
    setError(null)
  }

  function save(completed: boolean) {
    const parsed = parseRowForm(fields, sets, completed, allowText)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    onSave(parsed.sets, notes.trim() || null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save(true) // the main action: save and mark done
  }

  const update = (key: 'reps' | 'rpe') => (e: ChangeEvent<HTMLInputElement>) => change({ [key]: e.target.value })

  // ---- Weight: chips, −/+ buttons, or typing. Per set, a chip fills the box last tapped.
  // On an accessory the boxes take text too (#84): the full keyboard instead of the number pad, and no −/+
  // while the box holds text. Chips can be text as well ("stack 12").
  const weightRef = useRef<HTMLInputElement>(null)
  const weightInputId = useId()
  const weightLabelId = useId()
  const recent = useRecentWeights(exercise.exerciseId)
  const chips = chipsWithLastWeek(recent, exercise.lastWeek) // last week's marked, and always there (#109)
  const lastWeight = recent?.find((w): w is number => typeof w === 'number') ?? null // most recent first
  const [activeSet, setActiveSet] = useState(0)
  const perSet = fields.mode === 'each'
  const current = (perSet ? (fields.weights[activeSet] ?? '') : fields.weight).trim()
  const isCurrent = (chip: number | string) => (typeof chip === 'number' ? weightValue(current) === chip : current === chip)
  const weightIsText = allowText && fields.weight.trim() !== '' && weightValue(fields.weight) === null
  const weightInputMode = allowText ? 'text' : 'decimal'

  const setWeight = (weight: string) =>
    perSet ? change({ weights: fields.weights.map((w, i) => (i === activeSet ? weight : w)) }) : change({ weight })
  const setOneWeight = (i: number, weight: string) => change({ weights: fields.weights.map((w, j) => (j === i ? weight : w)) })

  // "+ Add new": a weight that isn't a chip. Clear the field and focus it, which opens the keyboard.
  // focus() runs inside the tap handler, so iOS allows the keyboard to open.
  const addNew = () => {
    setWeight('')
    if (perSet) document.getElementById(`${weightInputId}-${activeSet}`)?.focus()
    else weightRef.current?.focus()
  }

  // ---- A backdown row (#66): its top set, and the weights it works out to. A suggestion fills every set.
  const backdown = backdownView(exercise, dayRows)
  const everySet = perSet ? (new Set(fields.weights).size === 1 ? weightValue(fields.weights[0]) : null) : weightValue(fields.weight)
  const fillEvery = (weight: number) => change({ weight: String(weight), weights: fields.weights.map(() => String(weight)) })

  return (
    <dialog
      ref={dialogRef}
      className="set-sheet"
      aria-labelledby="set-sheet-title"
      onClose={onClose} // fires on Esc, Cancel, a tap on the backdrop, or a swipe down
      onClick={(e) => {
        if (e.target === dialogRef.current) dialogRef.current.close() // tap outside the sheet
      }}
    >
      <form className="set-sheet__body" onSubmit={handleSubmit} noValidate>
        {/* data-swipe-handle: a swipe down starting here closes the sheet, even when it's scrolled */}
        <div className="set-sheet__grabber" aria-hidden="true" data-swipe-handle />
        <h2 id="set-sheet-title" data-swipe-handle>
          {exercise.name}
        </h2>
        <p className="set-sheet__target" data-swipe-handle>
          Target: {formatRowTarget(sets)}
        </p>
        <CategoryPicker exercise={exercise} onSetCategory={onSetCategory} />
        {backdown && (
          <BackdownPanel
            exercise={exercise}
            dayRows={dayRows}
            view={backdown}
            selected={everySet}
            onFill={fillEvery}
            onSetTopSet={onSetTopSet}
            selectRef={topSetRef}
          />
        )}

        <div className="weight-picker" role="group" aria-labelledby={weightLabelId}>
          <div className="weight-picker__heading">
            {perSet ? (
              <span id={weightLabelId} className="weight-picker__label">
                Weight per set ({WEIGHT_UNIT}): leave a set empty if you didn't do it
              </span>
            ) : (
              <label id={weightLabelId} htmlFor={weightInputId} className="weight-picker__label">
                {total > 1 ? `Weight for all ${total} sets (${WEIGHT_UNIT})` : `Weight (${WEIGHT_UNIT})`}
              </label>
            )}
            {total > 1 && (
              <button type="button" className="link-button weight-picker__mode" onClick={() => change(switchMode(fields))}>
                {perSet ? 'Same weight for every set' : 'Different weight per set'}
              </button>
            )}
          </div>
          {/* What was done on this row last week (#109): in view while today's weight is chosen */}
          {exercise.lastWeek && <p className="weight-picker__last-week">{lastWeekLine(exercise.lastWeek)}</p>}

          {perSet ? (
            <div className="weight-picker__sets">
              {fields.weights.map((w, i) => (
                <label key={sets[i].id}>
                  <span>Set {i + 1}</span>
                  <input
                    id={`${weightInputId}-${i}`}
                    inputMode={weightInputMode}
                    autoComplete="off"
                    placeholder="—"
                    value={w}
                    onFocus={() => setActiveSet(i)}
                    onChange={(e) => setOneWeight(i, e.target.value)}
                  />
                </label>
              ))}
            </div>
          ) : (
            <div className={weightIsText ? 'weight-picker__stepper weight-picker__stepper--text' : 'weight-picker__stepper'}>
              {!weightIsText && (
                <button
                  type="button"
                  className="weight-picker__step"
                  aria-label={`Decrease weight by ${WEIGHT_STEP} ${WEIGHT_UNIT}`}
                  onClick={() => setWeight(stepWeight(fields.weight, -WEIGHT_STEP, lastWeight))}
                >
                  −{WEIGHT_STEP}
                </button>
              )}
              {/* type=text + inputMode: phone shows a number pad, without type=number's quirks (the full
                  keyboard on an accessory, #84). Not auto-focused: the keyboard would cover the chips,
                  which are the fast path. */}
              <input
                ref={weightRef}
                id={weightInputId}
                inputMode={weightInputMode}
                autoComplete="off"
                placeholder={allowText ? 'kg or text' : '—'}
                value={fields.weight}
                onChange={(e) => setWeight(e.target.value)}
              />
              {!weightIsText && (
                <button
                  type="button"
                  className="weight-picker__step"
                  aria-label={`Increase weight by ${WEIGHT_STEP} ${WEIGHT_UNIT}`}
                  onClick={() => setWeight(stepWeight(fields.weight, WEIGHT_STEP, lastWeight))}
                >
                  +{WEIGHT_STEP}
                </button>
              )}
            </div>
          )}

          <div
            className="weight-picker__chips"
            role="group"
            aria-label={perSet ? `Recent weights, for set ${activeSet + 1}` : 'Recent weights'}
            aria-busy={recent === null}
          >
            {chips?.chips.map((w) => {
              const lastWeek = chips.lastWeek.has(String(w))
              return (
                <button
                  key={String(w)}
                  type="button"
                  className={lastWeek ? 'weight-chip weight-chip--last-week' : 'weight-chip'}
                  aria-pressed={isCurrent(w)} // highlights the chip that matches the field
                  aria-label={lastWeek ? `${w}${typeof w === 'number' ? ` ${WEIGHT_UNIT}` : ''}, last week` : undefined}
                  onClick={() => setWeight(String(w))}
                >
                  {w}
                  {lastWeek && (
                    <span className="weight-chip__tag" aria-hidden="true">
                      last wk
                    </span>
                  )}
                </button>
              )
            })}
            <button type="button" className="weight-chip weight-chip--new" onClick={addNew}>
              + Add new
            </button>
          </div>
        </div>

        <div className="set-sheet__fields">
          <label>
            <span>{total > 1 ? 'Reps per set' : 'Reps'}</span>
            <input inputMode="numeric" autoComplete="off" placeholder="—" value={fields.reps} onChange={update('reps')} />
          </label>
          <div className="set-sheet__rpe">
            <label>
              <span>RPE</span>
              <input
                inputMode="text" // a range needs the "-" key ("7-8"), which a decimal pad may not have
                autoComplete="off"
                placeholder={prescribed ?? '—'}
                value={fields.rpe}
                onChange={update('rpe')}
              />
            </label>
            {/* #63: the RPE as the coach wrote it, a range included. Pressed while the box says it;
                typing something else unpresses it, and pressing it again clears the box. */}
            {prescribed !== null && (
              <button
                type="button"
                className="weight-chip set-sheet__as-prescribed"
                aria-pressed={asPrescribed}
                onClick={() => change({ rpe: asPrescribed ? '' : prescribed })}
              >
                As prescribed ({prescribed})
              </button>
            )}
          </div>
        </div>

        <label htmlFor={notesId} className="set-sheet__notes-label">
          Notes for {exercise.name}
        </label>
        <textarea
          id={notesId}
          className="set-sheet__notes"
          rows={2}
          maxLength={2000} // the same limit as the server
          placeholder="How it felt, what to change…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />

        {error && (
          <p className="set-sheet__error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="button set-sheet__save">
          {done === total && total > 0 ? 'Save' : 'Save & mark done'}
        </button>
        <div className="set-sheet__secondary">
          {done > 0 && (
            <button type="button" className="link-button" onClick={() => save(false)}>
              Mark not done
            </button>
          )}
          <button type="button" className="link-button" onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}

// A backdown row's top set and the weights it works out to (#66). Choosing a top set saves it at once (it's
// about the row, not this log); a suggestion only fills the weight boxes, saved with the row.
function BackdownPanel({
  exercise,
  dayRows,
  view,
  selected,
  onFill,
  onSetTopSet,
  selectRef,
}: {
  exercise: DayExercise
  dayRows: DayExercise[]
  view: BackdownView
  selected: number | null // the weight every set has, if they all have the same
  onFill: (weight: number) => void
  onSetTopSet: Props['onSetTopSet']
  selectRef: RefObject<HTMLSelectElement | null>
}) {
  const b = exercise.backdown!
  const selectId = useId()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const earlier = dayRows.filter((r) => r.position < exercise.position)
  const value = b.topRowId === null ? '' : `${b.topRowId}${b.topSetNo === null ? '' : `:${b.topSetNo}`}`

  const choose = async (choice: string) => {
    const [row, set] = choice.split(':')
    setSaving(true)
    setError(await onSetTopSet(row ? Number(row) : null, set ? Number(set) : null))
    setSaving(false)
  }

  return (
    <div className="backdown" data-saving={saving || undefined}>
      <label htmlFor={selectId} className="backdown__label">
        Top set
      </label>
      <select ref={selectRef} id={selectId} className="backdown__select" value={value} disabled={saving} onChange={(e) => void choose(e.target.value)}>
        {b.topRowId === null && <option value="">Choose the top set</option>}
        {earlier.map((r) => {
          const weighed = r.sets.filter((s) => s.weight !== null)
          // Sets to pick from: when their saved weights differ, or one was picked before.
          const bySet = new Set(weighed.map((s) => s.weight)).size > 1 || (b.topRowId === r.dayExerciseId && b.topSetNo !== null)
          return [
            <option key={r.dayExerciseId} value={String(r.dayExerciseId)}>
              {topRowLabel(r)}
              {bySet ? ' · heaviest' : ''}
            </option>,
            ...(bySet
              ? r.sets.map((s) => (
                  <option key={`${r.dayExerciseId}:${s.setNo}`} value={`${r.dayExerciseId}:${s.setNo}`}>
                    {topRowLabel(r, s.setNo)}
                    {s.weight === null ? '' : ` (${s.weight} kg)`}
                  </option>
                ))
              : []),
          ]
        })}
      </select>
      {error && (
        <p className="backdown__hint backdown__hint--error" role="alert">
          {error}
        </p>
      )}

      {view.top === null || view.options.length === 0 ? (
        <p className="backdown__hint">
          {view.topRow ? `Log ${topRowLabel(view.topRow, b.topSetNo)} to see the weights for ${view.label}.` : `Choose the top set to see the weights for ${view.label}.`}
        </p>
      ) : (
        <div className="backdown__suggest" role="group" aria-label={`${view.label} of ${view.top} kg: fill every set`}>
          <span className="backdown__of">
            {view.label} of {view.top}:
          </span>
          {view.options.map((o) => (
            <button
              key={o.weight}
              type="button"
              className="weight-chip backdown__chip"
              aria-pressed={selected === o.weight}
              onClick={() => onFill(o.weight)}
            >
              {o.weight} <span className="backdown__pct">−{o.pct}%</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---- The exercise's category (#97): changed here, for every day and block that has the exercise ----

const CATEGORIES: { category: Category; label: string; means: string }[] = [
  { category: 'squat', label: 'Squat', means: 'A main lift: listed first, under Squat in By lift.' },
  { category: 'bench', label: 'Bench', means: 'A main lift: listed first, under Bench in By lift.' },
  { category: 'deadlift', label: 'Deadlift', means: 'A main lift: listed first, under Deadlift in By lift.' },
  { category: 'accessory', label: 'Accessory', means: 'Listed after the main lifts. Its weight can be text, like “stack 12”.' },
]
const labelOf = (category: Category) => CATEGORIES.find((c) => c.category === category)!.label

// One button, "Category: Squat", opening the four choices. Picking one saves it at once (the day then reloads,
// so the cards' order, tabs and backdowns follow). A category the import couldn't guess starts open, with a
// button to keep it as it is.
function CategoryPicker({ exercise, onSetCategory }: { exercise: DayExercise; onSetCategory: (category: Category) => Promise<string | null> }) {
  const [open, setOpen] = useState(exercise.categoryUnsure)
  const [saving, setSaving] = useState<Category | null>(null)
  const [error, setError] = useState<string | null>(null)
  const panelId = useId()
  const name = useId()
  const shown = saving ?? exercise.category

  async function choose(category: Category) {
    setSaving(category)
    setError(null)
    const failed = await onSetCategory(category)
    setSaving(null)
    if (failed) setError(failed)
    else setOpen(false)
  }

  return (
    <div className="category-picker" data-saving={saving !== null || undefined}>
      <button
        type="button"
        className="category-picker__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <span>
          Category: <strong>{labelOf(exercise.category)}</strong>
          {exercise.categoryUnsure && <span className="category-picker__unsure">, to check</span>}
        </span>
        <span className="category-picker__chevron" aria-hidden="true">
          ›
        </span>
      </button>
      {open && (
        <div id={panelId} className="category-picker__panel">
          {exercise.categoryUnsure && (
            <p className="category-picker__check">
              The name doesn’t say which lift, so it was imported as an accessory. Is that right?
            </p>
          )}
          <fieldset className="category-picker__choices" disabled={saving !== null}>
            <legend className="visually-hidden">Category for {exercise.name}</legend>
            {CATEGORIES.map((c) => (
              <label key={c.category} className="category-choice">
                <input type="radio" name={name} value={c.category} checked={shown === c.category} onChange={() => void choose(c.category)} />
                <span className="category-choice__text">
                  <span className="category-choice__label">{c.label}</span>
                  <span className="category-choice__means">{c.means}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {exercise.categoryUnsure && (
            <button type="button" className="link-button" disabled={saving !== null} onClick={() => void choose(exercise.category)}>
              Yes, keep it as {labelOf(exercise.category).toLowerCase()}
            </button>
          )}
          <p className="category-picker__note">Changes it everywhere {exercise.name} is in your program.</p>
        </div>
      )}
      <p role="status" className="category-picker__status">
        {saving !== null ? 'Saving…' : ''}
      </p>
      {error && (
        <p className="set-sheet__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
