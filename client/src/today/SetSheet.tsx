import { type ChangeEvent, type FormEvent, useEffect, useId, useRef, useState } from 'react'
import type { SetChanges } from '../api/sets'
import type { DayExercise, WorkoutSet } from '../api/types'
import { formatTarget, WEIGHT_UNIT } from './format'
import { initialFields, parseSetForm, stepWeight, WEIGHT_STEP, weightValue } from './setForm'
import { useRecentWeights } from './useRecentWeights'
import './set-sheet.css'

type Props = {
  exercise: DayExercise
  set: WorkoutSet
  onSave: (changes: SetChanges, notes: string | null) => void // notes: the exercise's, trimmed (blank → null)
  onClose: () => void
}

// Bottom sheet for logging one set. Built on the native <dialog>: showModal() gives focus
// trapping, Esc-to-close and an inert background for free (better accessibility than a hand-made overlay).
export function SetSheet({ exercise, set, onSave, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [fields, setFields] = useState(() => initialFields(set))
  // Notes belong to the exercise (like the Notes cell of its row in the coach's sheet), so every set
  // of it shows the same notes.
  const [notes, setNotes] = useState(exercise.notes ?? '')
  const notesId = useId()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  function save(completed: boolean) {
    const parsed = parseSetForm(fields)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    onSave({ ...parsed.values, completed }, notes.trim() || null)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save(true) // the main action: save and mark done
  }

  const update = (key: keyof typeof fields) => (e: ChangeEvent<HTMLInputElement>) => {
    setFields({ ...fields, [key]: e.target.value })
    setError(null)
  }

  // ---- Weight picker: chips, −/+ buttons, or typing
  const weightRef = useRef<HTMLInputElement>(null)
  const weightInputId = useId()
  const weightLabelId = useId()
  const recent = useRecentWeights(exercise.exerciseId)
  const lastWeight = recent?.[0] ?? null // most recent first
  const current = weightValue(fields.weight)

  const setWeight = (weight: string) => {
    setFields({ ...fields, weight })
    setError(null)
  }

  // "+ Add new": a weight that isn't a chip. Clear the field and focus it, which opens the number pad.
  // focus() runs inside the tap handler, so iOS allows the keyboard to open.
  const addNew = () => {
    setWeight('')
    weightRef.current?.focus()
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
        <h2 id="set-sheet-title">
          {exercise.name} · Set {set.setNo}
        </h2>
        <p className="set-sheet__target">Target: {formatTarget(set)}</p>

        <div className="weight-picker" role="group" aria-labelledby={weightLabelId}>
          <label id={weightLabelId} htmlFor={weightInputId} className="weight-picker__label">
            Weight ({WEIGHT_UNIT})
          </label>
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
              onChange={update('weight')}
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
          <div className="weight-picker__chips" role="group" aria-label="Recent weights" aria-busy={recent === null}>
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
            <span>Reps</span>
            <input inputMode="numeric" autoComplete="off" placeholder="—" value={fields.reps} onChange={update('reps')} />
          </label>
          <label>
            <span>RPE</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              placeholder={set.targetRpe?.toString() ?? '—'}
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
          {set.completed ? 'Save' : 'Save & mark done'}
        </button>
        <div className="set-sheet__secondary">
          {set.completed && (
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
