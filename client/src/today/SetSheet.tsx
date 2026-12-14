import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import type { SetChanges } from '../api/sets'
import type { DayExercise, WorkoutSet } from '../api/types'
import { formatTarget } from './format'
import { initialFields, parseSetForm } from './setForm'
import './set-sheet.css'

type Props = {
  exercise: DayExercise
  set: WorkoutSet
  onSave: (changes: SetChanges) => void
  onClose: () => void
}

// Bottom sheet for logging one set. Built on the native <dialog>: showModal() gives focus
// trapping, Esc-to-close and an inert background for free (better accessibility than a hand-made overlay).
export function SetSheet({ exercise, set, onSave, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [fields, setFields] = useState(() => initialFields(set))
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
    onSave({ ...parsed.values, completed })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save(true) // the main action: save and mark done
  }

  const update = (key: keyof typeof fields) => (e: ChangeEvent<HTMLInputElement>) => {
    setFields({ ...fields, [key]: e.target.value })
    setError(null)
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

        <div className="set-sheet__fields">
          <label>
            <span>Weight (lb)</span>
            {/* type=text + inputMode: phone shows a number pad, without type=number's quirks */}
            <input
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              placeholder="—"
              value={fields.weight}
              onChange={update('weight')}
            />
          </label>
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
