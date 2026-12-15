import type { Day, WorkoutSet } from '../api/types'

// Every weight in the app is in kg (powerlifting is contested in kg). One constant, so the unit is
// written in one place: a later lb/kg setting would only need to change what this is.
export const WEIGHT_UNIT = 'kg'

// One card on Today is one row of the coach's sheet (#55), so it's described the way the sheet does.

// What was prescribed, exactly as the sheet says it: "3x10@9", "1x1@10kg more than top".
// Sets without sheet text (days built by hand) are written the same way: "5x5 @ 75%", "3x8 @ RPE 7".
// A block imported before #55 merged back-to-back rows into one exercise; each part is listed:
// "1x1@8, 2x4@-14%".
export function formatRowTarget(sets: WorkoutSet[]): string {
  const parts: { key: string; count: number; first: WorkoutSet }[] = []
  for (const set of sets) {
    const key = set.prescription ?? targetKey(set)
    const last = parts.at(-1)
    if (last && last.key === key) last.count++
    else parts.push({ key, count: 1, first: set })
  }
  if (parts.length === 0) return 'No target'
  return parts.map((p) => p.first.prescription ?? builtTarget(p.count, p.first)).join(', ')
}

const targetKey = (s: WorkoutSet) => JSON.stringify([s.targetReps, s.targetRepsMax, s.targetRpe, s.targetRpeMax, s.targetPct])

// 5 sets of 5 at 75% → "5x5 @ 75%"; 3 sets of 8–10 at RPE 9 → "3x8–10 @ RPE 9"
function builtTarget(count: number, set: WorkoutSet): string {
  const reps = range(set.targetReps, set.targetRepsMax)
  const intensity =
    set.targetRpe !== null ? `RPE ${range(set.targetRpe, set.targetRpeMax)}` : set.targetPct !== null ? `${set.targetPct}%` : ''
  const volume = reps === null ? `${count} ${count === 1 ? 'set' : 'sets'}` : `${count}x${reps}`
  return intensity ? `${volume} @ ${intensity}` : volume
}

// 8, 10 → "8–10"; 8, 8 or 8, null → "8"
function range(low: number | null, high: number | null): string | null {
  if (low === null) return null
  return high !== null && high !== low ? `${low}–${high}` : `${low}`
}

// What was logged, written like the sheet's Weight and RPE cells: "130 kg", "225/245/245 kg @ 8".
// Reps are shown when they differ from the target, or when there's no weight (bodyweight: "× 10").
// null when nothing is logged.
export function formatRowLogged(sets: WorkoutSet[]): string | null {
  const weights = perSet(sets.map((s) => s.weight))
  const repsDiffer = sets.some((s) => s.reps !== null && s.reps !== s.targetReps)
  const reps = repsDiffer || weights === null ? perSet(sets.map((s) => s.reps)) : null
  const rpe = perSet(sets.map((s) => s.rpe))
  const parts = [weights && `${weights} ${WEIGHT_UNIT}`, reps && `× ${reps}`, rpe && `@ ${rpe}`].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : null
}

// One value per set → "130" when they're all the same, "225/245/245" when not ("–" for a set without
// one), null when no set has one.
function perSet(values: (number | null)[]): string | null {
  if (values.every((v) => v === null)) return null
  if (values.every((v) => v === values[0])) return String(values[0])
  return values.map((v) => (v === null ? '–' : String(v))).join('/')
}

// How much of the row is done.
export function rowProgress(sets: WorkoutSet[]): { done: number; total: number } {
  return { done: sets.filter((s) => s.completed).length, total: sets.length }
}

// "Next: Rest day (Sunday), then Monday": after a finished session, Today has moved past the rest day, so
// say it's there (#65). Several in a row: "Rest days (Saturday, Sunday)".
export function restHint(day: Pick<Day, 'name' | 'restBefore'>): string {
  const names = day.restBefore.map((r) => r.name).join(', ')
  return `Next: ${day.restBefore.length > 1 ? 'Rest days' : 'Rest day'} (${names}), then ${day.name}`
}
