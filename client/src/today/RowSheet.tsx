import { type ChangeEvent, type FormEvent, useEffect, useId, useRef, useState } from 'react'
import type { DayExercise } from '../api/types'
import { formatRowTarget, rowProgress, WEIGHT_UNIT } from './format'
import { initialRowFields, parseRowForm, type RowFields, type SetSave, switchMode } from './rowForm'
import { stepWeight, WEIGHT_STEP, weightValue } from './setForm'
import { useRecentWeights } from './useRecentWeights'
import './set-sheet.css'

type Props = {
  exercise: DayExercise
  onSave: (sets: SetSave[], notes: string | null) => void // notes: trimmed (blank → null)
  onClose: () => void
}

// Bottom sheet for logging one row of the day (#55), the way the coach's sheet logs it: one weight for
// every set (or one per set), one reps and one RPE for the row, and the row's notes.
// Built on the native <dialog>: showModal() gives focus trapping, Esc-to-close and an inert background
// for free (better accessibility than a hand-made overlay).
export function RowSheet({ exercise, onSave, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { sets } = exercise
  const [fields, setFields] = useState(() => initialRowFields(sets))
  const [notes, setNotes] = useState(exercise.notes ?? '')
  const notesId = useId()
  const [error, setError] = useState<string | null>(null)
  const { done, total } = rowProgress(sets)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const change = (next: Partial<RowFields>) => {
    setFields((f) => ({ ...f, ...next }))
    setError(null)
  }

  function save(completed: boolean) {
    const parsed = parseRowForm(fields, sets, completed)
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
  const weightRef = useRef<HTMLInputElement>(null)
  const weightInputId = useId()
  const weightLabelId = useId()
  const recent = useRecentWeights(exercise.exerciseId)
  const lastWeight = recent?.[0] ?? null // most recent first
  const [activeSet, setActiveSet] = useState(0)
  const perSet = fields.mode === 'each'
  const current = weightValue(perSet ? (fields.weights[activeSet] ?? '') : fields.weight)

  const setWeight = (weight: string) =>
    perSet ? change({ weights: fields.weights.map((w, i) => (i === activeSet ? weight : w)) }) : change({ weight })
  const setOneWeight = (i: number, weight: string) => change({ weights: fields.weights.map((w, j) => (j === i ? weight : w)) })

  // "+ Add new": a weight that isn't a chip. Clear the field and focus it, which opens the number pad.
  // focus() runs inside the tap handler, so iOS allows the keyboard to open.
  const addNew = () => {
    setWeight('')
    if (perSet) document.getElementById(`${weightInputId}-${activeSet}`)?.focus()
    else weightRef.current?.focus()
  }

  return (
    <dialog
      ref={dialogRef}
      className="set-sheet"
      aria-labelledby="set-sheet-title"
      onClose={onClose} // fires on Esc, Cancel, or a tap on the backdrop
      onClick={(e) => {
        if (e.target === dialogRef.current) dialogRef.current.close() // tap outside the sheet
      }}
    >
      <form className="set-sheet__body" onSubmit={handleSubmit} noValidate>
        <div className="set-sheet__grabber" aria-hidden="true" />
        <h2 id="set-sheet-title">{exercise.name}</h2>
        <p className="set-sheet__target">Target: {formatRowTarget(sets)}</p>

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

          {perSet ? (
            <div className="weight-picker__sets">
              {fields.weights.map((w, i) => (
                <label key={sets[i].id}>
                  <span>Set {i + 1}</span>
                  <input
                    id={`${weightInputId}-${i}`}
                    inputMode="decimal"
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
            <div className="weight-picker__stepper">
              <button
                type="button"
                className="weight-picker__step"
                aria-label={`Decrease weight by ${WEIGHT_STEP} ${WEIGHT_UNIT}`}
                onClick={() => setWeight(stepWeight(fields.weight, -WEIGHT_STEP, lastWeight))}
              >
                −{WEIGHT_STEP}
              </button>
              {/* type=text + inputMode: phone shows a number pad, without type=number's quirks.
                  Not auto-focused: the keyboard would cover the chips, which are the fast path. */}
              <input
                ref={weightRef}
                id={weightInputId}
                inputMode="decimal"
                autoComplete="off"
                placeholder="—"
                value={fields.weight}
                onChange={(e) => setWeight(e.target.value)}
              />
              <button
                type="button"
                className="weight-picker__step"
                aria-label={`Increase weight by ${WEIGHT_STEP} ${WEIGHT_UNIT}`}
                onClick={() => setWeight(stepWeight(fields.weight, WEIGHT_STEP, lastWeight))}
              >
                +{WEIGHT_STEP}
              </button>
            </div>
          )}

          <div
            className="weight-picker__chips"
            role="group"
            aria-label={perSet ? `Recent weights, for set ${activeSet + 1}` : 'Recent weights'}
            aria-busy={recent === null}
          >
            {recent?.map((w) => (
              <button
                key={w}
                type="button"
                className="weight-chip"
                aria-pressed={current === w} // highlights the chip that matches the field
                onClick={() => setWeight(String(w))}
              >
                {w}
              </button>
            ))}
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
          <label>
            <span>RPE</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder={sets[0]?.targetRpe?.toString() ?? '—'}
              value={fields.rpe}
              onChange={update('rpe')}
            />
          </label>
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
