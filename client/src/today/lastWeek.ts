import type { LastWeekSet } from '../api/types'
import { rpeText } from './rowForm'

// What was done on this row last week (#109), for the logging sheet: a line under the weight label, and the
// recent-weight chips with last week's marked. Information only: nothing is filled in or saved from it.

type Sets = (LastWeekSet | null)[]

const weightOf = (s: LastWeekSet) => s.weightText ?? (s.weight === null ? null : String(s.weight))

// "200", or per set "225 / 245 / –" (a set not done: "–"). null when no set has the value.
function part(sets: Sets, value: (s: LastWeekSet) => string | null): string | null {
  const values = sets.map((s) => (s ? value(s) : null))
  if (values.every((v) => v === null)) return null
  const same = values.every((v) => v !== null && v === values[0])
  return same ? values[0] : values.map((v) => v ?? '–').join(' / ')
}

// "Last week: 200 kg × 3 @ 8", "Last week: 225 / 245 / 245 kg × 5 @ 7 / 8 / 8", "Last week: stack 12 × 10".
// " kg" only when every weight is a number (a text weight says its own unit, #84).
export function lastWeekLine(sets: Sets): string {
  const weight = part(sets, weightOf)
  const numbersOnly = sets.every((s) => s === null || s.weightText === null)
  const reps = part(sets, (s) => (s.reps === null ? null : String(s.reps)))
  const rpe = part(sets, (s) => rpeText(s.rpe, s.rpeMax) || null)
  const pieces = [weight && `${weight}${numbersOnly ? ' kg' : ''}`, reps && `× ${reps}`, rpe && `@ ${rpe}`].filter(Boolean)
  return `Last week: ${pieces.length > 0 ? pieces.join(' ') : 'done'}`
}

// Last week's weights, each once, in set order (numbers, or an accessory's text).
export function lastWeekWeights(sets: Sets): (number | string)[] {
  const all = sets.flatMap((s): (number | string)[] => (s === null ? [] : s.weightText !== null ? [s.weightText] : s.weight !== null ? [s.weight] : []))
  return [...new Set(all)]
}

// The chips: last week's weights first and marked, in set order, so the usual starting point is the first one
// under the thumb (#114); then the other recent weights in their order, without those. null while the recent
// weights load.
export function chipsWithLastWeek(recent: (number | string)[] | null, sets: Sets | null): { chips: (number | string)[]; lastWeek: Set<string> } | null {
  if (recent === null) return null
  const last = sets ? lastWeekWeights(sets) : []
  const marked = new Set(last.map(String))
  return { chips: [...last, ...recent.filter((w) => !marked.has(String(w)))], lastWeek: marked }
}
