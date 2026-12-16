import type { Backdown, DayExercise } from '../api/types'
import { formatRowTarget } from './format'
import { WEIGHT_STEP } from './setForm'

// Backdown rows (#66): the coach writes them as a % off the top set ("2x6@-12%"). Once the top set has a
// saved weight, these are the weights to load, rounded to what the plates allow. Pure functions, unit
// tested; nothing here saves anything.

// A weight to suggest, and how far below the top set it really is: 157.5 is 12.5% under 180.
export type BackdownOption = { weight: number; pct: number }

const EPSILON = 1e-6 // so 157.5 / 2.5 counts as exactly 63 steps despite floating point
const NEARLY_EXACT = 0.5 // kg: closer than this to a step, and that step is the only suggestion

// The weights for a backdown `pctLow`–`pctHigh`% off `top`, lightest first, in `step` kg steps:
// - One %: the steps either side of the target, or just the nearest when it's within 0.5 kg.
//   180 at -12% → 158.4 → 157.5 (-12.5%) and 160 (-11.1%); 185 at -15% → 157.25 → 157.5 only.
// - A range: every step inside it, at most 3 (lightest, middle, heaviest); if none falls inside, the
//   nearest step to each end.
// Nothing for a top set of 0 or less.
export function backdownOptions(top: number, pctLow: number, pctHigh: number, step = WEIGHT_STEP): BackdownOption[] {
  if (!(top > 0)) return []
  const option = (weight: number): BackdownOption => ({ weight, pct: Math.round((1 - weight / top) * 1000) / 10 })
  const below = (kg: number) => Math.floor(kg / step + EPSILON) * step
  const above = (kg: number) => Math.ceil(kg / step - EPSILON) * step
  const nearest = (kg: number) => Math.round(kg / step) * step
  const weights = (list: number[]) => [...new Set(list)].filter((w) => w > 0).sort((a, b) => a - b).map(option)

  if (pctLow === pctHigh) {
    const target = top * (1 - pctLow / 100)
    if (Math.abs(target - nearest(target)) <= NEARLY_EXACT + EPSILON) return weights([nearest(target)])
    return weights([below(target), above(target)])
  }
  const lightest = top * (1 - pctHigh / 100)
  const heaviest = top * (1 - pctLow / 100)
  const first = above(lightest)
  const last = below(heaviest)
  if (first > last + EPSILON) return weights([nearest(lightest), nearest(heaviest)])
  const steps = Math.round((last - first) / step) + 1
  return weights(steps <= 3 ? Array.from({ length: steps }, (_, i) => first + i * step) : [first, nearest((first + last) / 2), last])
}

// The top set's weight: the chosen set's saved weight, or the heaviest saved set when none was chosen.
// null when nothing is saved yet.
export function topSetWeight(row: DayExercise | undefined, setNo: number | null): number | null {
  if (!row) return null
  if (setNo !== null) return row.sets.find((s) => s.setNo === setNo)?.weight ?? null
  const saved = row.sets.map((s) => s.weight).filter((w): w is number => w !== null)
  return saved.length > 0 ? Math.max(...saved) : null
}

// "−12%", "−12–14%"
export function pctLabel(b: Pick<Backdown, 'pctLow' | 'pctHigh'>): string {
  return b.pctLow === b.pctHigh ? `−${b.pctLow}%` : `−${b.pctLow}–${b.pctHigh}%`
}

// "Low Bar Squat 1x6@8", plus "· set 2" when one set was chosen.
export function topRowLabel(row: DayExercise, setNo: number | null = null): string {
  return `${row.name} ${formatRowTarget(row.sets)}${setNo === null ? '' : ` · set ${setNo}`}`
}

// "157.5 or 160"; "155, 157.5 or 160"
export function joinWeights(options: BackdownOption[]): string {
  const w = options.map((o) => String(o.weight))
  return w.length <= 1 ? (w[0] ?? '') : `${w.slice(0, -1).join(', ')} or ${w.at(-1)}`
}

// Everything the card and the logging sheet show for a backdown row, from the day's rows.
export type BackdownView = {
  label: string // "−12%"
  topRow: DayExercise | null
  top: number | null // the top set's saved weight
  options: BackdownOption[]
  line: string // the card's line
}

export function backdownView(exercise: DayExercise, dayRows: DayExercise[]): BackdownView | null {
  const b = exercise.backdown
  if (!b) return null
  const label = pctLabel(b)
  const topRow = dayRows.find((r) => r.dayExerciseId === b.topRowId) ?? null
  const top = topSetWeight(topRow ?? undefined, b.topSetNo)
  const options = top === null ? [] : backdownOptions(top, b.pctLow, b.pctHigh)
  const line = !topRow
    ? `${label} of the top set: not chosen yet`
    : top === null
      ? `${label} of ${topRowLabel(topRow, b.topSetNo)}: log it to see the weights`
      : `${label} of ${top}: ${joinWeights(options)}`
  return { label, topRow, top, options, line }
}
