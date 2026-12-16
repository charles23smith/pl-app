import { type FormEvent, useId, useState } from 'react'
import type { BlockCalendar } from '../api/types'
import { formatDate } from '../dates'

type Props = {
  program: BlockCalendar
  today: string // the phone's date, "2026-12-15"
  onSave: (startsOn: string) => Promise<string | null> // resolves with why it failed, or null once saved
}

// When the block starts (#73): every day's date follows from Week 1's first day, which can be any day of the
// week. A block with no start date
// yet (imported before #73) is asked for one; once set, it says when Week 1 starts, with Change.
// Nothing for a block whose days don't name weekdays: it can't have dates.
export function StartDate({ program, today, onSave }: Props) {
  const [editing, setEditing] = useState(false)
  if (!program.startWeekday) return null

  const save = async (startsOn: string) => {
    const error = await onSave(startsOn)
    if (!error) setEditing(false)
    return error
  }

  if (program.startsOn === null) {
    return <StartDateForm initial={program.suggestedStartsOn ?? ''} prompt onSave={save} />
  }
  if (editing) {
    return <StartDateForm initial={program.startsOn} onSave={save} onCancel={() => setEditing(false)} />
  }
  return (
    <p className="start-date start-date--line">
      Week 1 {program.startsOn > today ? 'starts' : 'started'} {formatDate(program.startsOn)}.{' '}
      <button type="button" className="link-button" onClick={() => setEditing(true)}>
        Change start date
      </button>
    </p>
  )
}

function StartDateForm({
  initial,
  prompt = false,
  onSave,
  onCancel,
}: {
  initial: string
  prompt?: boolean
  onSave: (startsOn: string) => Promise<string | null>
  onCancel?: () => void
}) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const inputId = useId()
  const hintId = useId()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (value === '') return
    setSaving(true)
    const failed = await onSave(value)
    setSaving(false)
    setError(failed)
  }

  return (
    <form className="start-date" onSubmit={submit}>
      {prompt && <p className="start-date__title">Add dates to this block</p>}
      <label htmlFor={inputId} className="start-date__label">
        Week 1 starts on
      </label>
      <input
        id={inputId}
        className="start-date__input"
        type="date"
        value={value}
        aria-describedby={hintId}
        onChange={(e) => {
          setValue(e.target.value)
          setError(null)
        }}
      />
      <p id={hintId} className={error ? 'start-date__hint start-date__hint--error' : 'start-date__hint'} role={error ? 'alert' : undefined}>
        {error ?? "Any day: it becomes Week 1 · Day 1. Every session stays on its weekday."}
      </p>
      <div className="start-date__actions">
        <button type="submit" className="button" disabled={saving || value === ''}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        {onCancel && (
          <button type="button" className="link-button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
